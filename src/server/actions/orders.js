/**
 * api/actions/orders.js
 * Order actions: create_order, update_order_status, get_orders.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleCreateOrder(client, res, params, currentUserId) {
  const orderId = 'o' + Date.now()

  const sql = `INSERT INTO orders (id, item_name, customer_id, tailor_id, price, status, size, color, notes, image)
               VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?)`
  const args = [
    orderId, params.itemName, currentUserId, params.tailorId,
    params.price, params.size, params.color, params.notes, params.image,
  ]

  await client.execute({ sql, args })
  return res.json({ success: true, orderId })
}

export async function handleUpdateOrderStatus(client, res, params, currentUserId) {
  // Only the tailor who owns the order can update its status
  const result = await client.execute({
    sql: 'UPDATE orders SET status = ? WHERE id = ? AND tailor_id = ?',
    args: [params.status, params.orderId, currentUserId],
  })

  if (result.rowsAffected === 0) {
    return res.status(403).json({ error: 'Not authorized to update this order status' })
  }

  return res.json({ success: true })
}

export async function handleGetOrders(client, res, params, currentUserId) {
  const sql = `
    SELECT o.*,
           u_tailor.first_name as tailor_first_name, u_tailor.last_name as tailor_last_name,
           u_tailor.username as tailor_username, u_tailor.whatsapp as tailor_phone,
           u_customer.first_name as customer_first_name, u_customer.last_name as customer_last_name,
           u_customer.username as customer_username, u_customer.whatsapp as customer_phone
    FROM orders o
    JOIN users u_tailor ON o.tailor_id = u_tailor.id
    JOIN users u_customer ON o.customer_id = u_customer.id
    WHERE o.customer_id = ? OR o.tailor_id = ?
    ORDER BY o.created_at DESC
  `
  const args = [currentUserId, currentUserId]

  const result = await client.execute({ sql, args })
  return res.json({ orders: mapRows(result) })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
