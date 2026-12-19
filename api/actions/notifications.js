/**
 * api/actions/notifications.js
 * Notification actions: create_notification.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleCreateNotification(client, res, params, currentUserId) {
  // Notifications are only created for the authenticated user
  const sql = 'INSERT INTO notifications (user_id, message, is_unread, type, target_id) VALUES (?, ?, 1, ?, ?)'
  const args = [currentUserId, params.message, params.type || null, params.targetId || null]

  await client.execute({ sql, args })
  return res.json({ success: true })
}
