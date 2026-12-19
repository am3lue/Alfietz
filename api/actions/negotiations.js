/**
 * api/actions/negotiations.js
 * Negotiation actions: create_negotiation, update_negotiation_status, get_negotiations.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleCreateNegotiation(client, res, params, currentUserId) {
  const negId = 'n' + Date.now()

  // The authenticated user is always the customer initiating the negotiation
  const sql = `INSERT INTO negotiations (id, item_name, customer_id, tailor_id, proposed_price, status, size, color, notes, image)
               VALUES (?, ?, ?, ?, ?, 'Awaiting Reply', ?, ?, ?, ?)`
  const args = [
    negId, params.itemName, currentUserId, params.tailorId,
    params.price, params.size, params.color, params.notes, params.image,
  ]

  await client.execute({ sql, args })

  // Publish real-time event to the tailor's room
  try {
    const { publishEvent } = await import('../lib/events.js')
    await publishEvent('negotiation:new', {
      negotiationId: negId,
      customerId: currentUserId,
    }, `user-${params.tailorId}`)
  } catch {
    // Events are optional
  }

  return res.json({ success: true, negotiationId: negId })
}

export async function handleUpdateNegotiationStatus(client, res, params, currentUserId) {
  // Only the parties involved can update a negotiation
  const sql = `UPDATE negotiations SET status = ?
               WHERE id = ? AND (customer_id = ? OR tailor_id = ?)`
  const args = [params.status, params.negotiationId, currentUserId, currentUserId]

  const result = await client.execute({ sql, args })

  if (result.rowsAffected === 0) {
    return res.status(403).json({ error: 'Not authorized to update this negotiation' })
  }

  return res.json({ success: true })
}

export async function handleGetNegotiations(client, res, params, currentUserId) {
  const sql = `
    SELECT n.*,
           u_cust.first_name as customer_first_name, u_cust.last_name as customer_last_name,
           u_cust.username as customer_username, u_cust.avatar as customer_avatar,
           u_tail.first_name as tailor_first_name, u_tail.last_name as tailor_last_name,
           u_tail.username as tailor_username, u_tail.avatar as tailor_avatar,
           p.name as product_name, p.image as product_image
    FROM negotiations n
    JOIN users u_cust ON n.customer_id = u_cust.id
    JOIN users u_tail ON n.tailor_id = u_tail.id
    LEFT JOIN products p ON n.item_name = p.name AND (n.customer_id = p.owner_id OR n.tailor_id = p.owner_id)
    WHERE n.customer_id = ? OR n.tailor_id = ?
    ORDER BY n.created_at DESC
  `
  const args = [currentUserId, currentUserId]

  const result = await client.execute({ sql, args })
  return res.json({ negotiations: mapRows(result) })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
