/**
 * api/actions/chat.js
 * Chat actions: send_message, get_messages, mark_messages_read, get_chats, check_new_messages.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleSendMessage(client, res, params, currentUserId) {
  // Sender is always the authenticated user — prevents impersonation
  const sql = 'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)'
  const args = [currentUserId, params.receiverId, params.content]

  await client.execute({ sql, args })

  // Publish real-time event (if Redis/socket is configured)
  try {
    const { publishEvent } = await import('../lib/events.js')
    await publishEvent('chat:new', { senderId: currentUserId, content: params.content }, `user-${params.receiverId}`)
  } catch {
    // Events are optional — don't block message sending
  }

  return res.json({ success: true })
}

export async function handleGetMessages(client, res, params, currentUserId) {
  const limit = Math.min(parseInt(params.limit) || 50, 200)
  const offset = parseInt(params.offset) || 0

  const sql = `SELECT * FROM messages
               WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
               ORDER BY created_at DESC
               LIMIT ? OFFSET ?`
  const args = [currentUserId, params.otherId, params.otherId, currentUserId, limit, offset]

  const result = await client.execute({ sql, args })
  return res.json({ messages: mapRows(result) })
}

export async function handleMarkMessagesRead(client, res, params, currentUserId) {
  // Only the receiver can mark messages as read
  const result = await client.execute({
    sql: 'UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND sender_id = ?',
    args: [currentUserId, params.senderId],
  })

  return res.json({ success: true, marked: result.rowsAffected })
}

export async function handleGetChats(client, res, params, currentUserId) {
  const sql = `
    SELECT u.id, u.username, u.first_name, u.last_name, u.avatar,
           (SELECT content FROM messages
            WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id)
            ORDER BY created_at DESC LIMIT 1) as last_message,
           (SELECT created_at FROM messages
            WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id)
            ORDER BY created_at DESC LIMIT 1) as last_message_time,
           (SELECT COUNT(*) FROM messages
            WHERE sender_id = u.id AND receiver_id = ? AND is_read = 0) as unread_count
    FROM users u
    WHERE u.id IN (
      SELECT DISTINCT sender_id FROM messages WHERE receiver_id = ?
      UNION
      SELECT DISTINCT receiver_id FROM messages WHERE sender_id = ?
      UNION
      SELECT DISTINCT customer_id FROM negotiations WHERE tailor_id = ?
      UNION
      SELECT DISTINCT tailor_id FROM negotiations WHERE customer_id = ?
    )
  `
  const args = [
    currentUserId, currentUserId, currentUserId, currentUserId, currentUserId,
    currentUserId, currentUserId, currentUserId, currentUserId,
  ]

  const result = await client.execute({ sql, args })
  return res.json({ chats: mapRows(result) })
}

export async function handleCheckNewMessages(client, res, params, currentUserId) {
  const lastId = parseInt(params.lastMessageId) || 0

  const [newMsgRes, maxIdRes] = await Promise.all([
    client.execute({
      sql: "SELECT COUNT(*) as cnt FROM messages WHERE (sender_id = ? OR receiver_id = ?) AND id > ?",
      args: [currentUserId, currentUserId, lastId],
    }),
    client.execute({
      sql: "SELECT COALESCE(MAX(id), 0) as max_id FROM messages WHERE (sender_id = ? OR receiver_id = ?)",
      args: [currentUserId, currentUserId],
    }),
  ])

  return res.json({
    hasNew: parseInt(newMsgRes.rows[0]?.cnt || 0, 10) > 0,
    count: sanitize(newMsgRes.rows[0]?.cnt || 0),
    maxMessageId: sanitize(maxIdRes.rows[0]?.max_id || 0),
  })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
