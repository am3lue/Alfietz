/**
 * api/actions/likes.js
 * Like/favorite actions: toggle_like.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleToggleLike(client, res, params, currentUserId) {
  const productId = params.productId

  const isAdding = params.isAdding !== false // default true

  if (isAdding) {
    await client.execute({
      sql: 'INSERT OR IGNORE INTO favorites (user_id, product_id) VALUES (?, ?)',
      args: [currentUserId, productId],
    })
    await client.execute({
      sql: 'UPDATE products SET likes_count = likes_count + 1 WHERE id = ?',
      args: [productId],
    })
  } else {
    await client.execute({
      sql: 'DELETE FROM favorites WHERE user_id = ? AND product_id = ?',
      args: [currentUserId, productId],
    })
    await client.execute({
      sql: 'UPDATE products SET likes_count = MAX(0, likes_count - 1) WHERE id = ?',
      args: [productId],
    })
  }

  return res.json({ success: true })
}
