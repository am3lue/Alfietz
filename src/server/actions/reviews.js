/**
 * api/actions/reviews.js
 * Review actions: write_review, submit_app_review, get_reviews.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleWriteReview(client, res, params, currentUserId) {
  // Review is always written by the authenticated user
  const productId = params.productId

  const sql = 'INSERT INTO reviews (product_id, user_id, rating, text, image) VALUES (?, ?, ?, ?, ?)'
  const args = [productId, currentUserId, params.rating, params.text, params.image]

  await client.execute({ sql, args })
  return res.json({ success: true })
}

export async function handleSubmitAppReview(client, res, params, currentUserId) {
  // App review is always submitted by the authenticated user
  const sql = 'INSERT INTO app_reviews (user_id, rating, text, image) VALUES (?, ?, ?, ?)'
  const args = [currentUserId, params.rating, params.text, params.image]

  await client.execute({ sql, args })
  return res.json({ success: true })
}

export async function handleGetReviews(client, res, params) {
  const productId = params.productId

  const sql = `SELECT r.*, u.first_name, u.last_name, u.username, u.avatar as author_avatar
               FROM reviews r
               JOIN users u ON r.user_id = u.id
               WHERE r.product_id = ?
               ORDER BY r.created_at DESC
               LIMIT 50`
  const result = await client.execute({ sql, args: [productId] })

  return res.json({ reviews: mapRows(result) })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
