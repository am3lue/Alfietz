/**
 * api/actions/search.js
 * Search actions: search, get_product_details.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'
import { decodeId } from '../utils/id.js'

export async function handleSearch(client, res, params, currentUserId) {
  const query = (params.query || '').trim()
  const limit = Math.min(parseInt(params.limit) || 20, 50)

  let sql, args

  if (query) {
    // Full-text-ish search using LIKE on name, description, material
    sql = `SELECT p.*, c.name as categoryName
           FROM products p
           LEFT JOIN categories c ON p.category_id = c.id
           WHERE p.status = 'In Stock'
             AND (p.name LIKE ? OR p.description LIKE ? OR p.material LIKE ?)
           ORDER BY p.likes_count DESC, p.created_at DESC
           LIMIT ?`
    const like = `%${query}%`
    args = [like, like, like, limit]
  } else {
    sql = `SELECT p.*, c.name as categoryName
           FROM products p
           LEFT JOIN categories c ON p.category_id = c.id
           WHERE p.status = 'In Stock'
           ORDER BY p.created_at DESC
           LIMIT ?`
    args = [limit]
  }

  const result = await client.execute({ sql, args })
  return res.json({ products: mapRows(result), query })
}

export async function handleGetProductDetails(client, res, params) {
  let productId = params.productId
  const decoded = decodeId(productId)
  if (decoded != null) productId = decoded

  const productRes = await client.execute({
    sql: `SELECT p.*, c.name as categoryName, u.username as owner_username, u.first_name as owner_first_name, u.last_name as owner_last_name, u.avatar as owner_avatar, u.is_verified as owner_verified, u.whatsapp as sellerPhone
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN users u ON p.owner_id = u.id
          WHERE p.id = ?`,
    args: [productId],
  })

  if (productRes.rows.length === 0) {
    return res.status(404).json({ error: 'Product not found' })
  }

  const product = mapRows(productRes)[0]

  // Get reviews for this product
  const reviewsRes = await client.execute({
    sql: `SELECT r.*, u.first_name, u.last_name, u.username, u.avatar as author_avatar
          FROM reviews r
          JOIN users u ON r.user_id = u.id
          WHERE r.product_id = ?
          ORDER BY r.created_at DESC
          LIMIT 50`,
    args: [productId],
  })

  return res.json({ product, reviews: mapRows(reviewsRes) })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
