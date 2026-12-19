/**
 * api/actions/tailor.js
 * Tailor/Studio actions: get_tailor_details, get_tailor_console_data, get_initial_data.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleGetTailorDetails(client, res, params) {
  const username = params.username

  // Get the tailor user
  const userRes = await client.execute({
    sql: 'SELECT id, username, first_name, last_name, email, whatsapp, avatar, user_type, theme, gives, is_verified, last_city, last_country, profile_views FROM users WHERE username = ?',
    args: [username],
  })

  if (userRes.rows.length === 0) {
    return res.status(404).json({ error: 'Tailor not found' })
  }

  const tailor = userRes.rows[0]
  const tailorId = sanitize(tailor.id)

  // Get tailor profile
  const profileRes = await client.execute({
    sql: 'SELECT * FROM tailor_profiles WHERE user_id = ?',
    args: [tailorId],
  })

  const profile = profileRes.rows.length > 0 ? profileRes.rows[0] : null

  // Get tailor's products
  const productsRes = await client.execute({
    sql: `SELECT p.*, c.name as categoryName FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.owner_id = ? AND p.status = 'In Stock'
          ORDER BY p.created_at DESC, p.id DESC`,
    args: [tailorId],
  })

  // Get reviews for tailor's products
  const reviewsRes = await client.execute({
    sql: `SELECT r.*, u.first_name, u.last_name, u.username, u.avatar as author_avatar
          FROM reviews r
          JOIN users u ON r.user_id = u.id
          WHERE r.product_id IN (SELECT id FROM products WHERE owner_id = ?)
          ORDER BY r.created_at DESC
          LIMIT 50`,
    args: [tailorId],
  })

  // Compute stats
  const likesRes = await client.execute({
    sql: 'SELECT COALESCE(SUM(likes_count), 0) as total_likes FROM products WHERE owner_id = ?',
    args: [tailorId],
  })
  const ordersRes = await client.execute({
    sql: 'SELECT COUNT(*) as total_clients FROM orders WHERE tailor_id = ?',
    args: [tailorId],
  })

  const s = {
    id: sanitize(tailor.id),
    username: sanitize(tailor.username),
    first_name: sanitize(tailor.first_name),
    last_name: sanitize(tailor.last_name),
    name: ((sanitize(tailor.first_name) || '') + ' ' + (sanitize(tailor.last_name) || '')).trim() || sanitize(tailor.username),
    avatar: sanitize(tailor.avatar),
    bio: sanitize(tailor.gives),
    whatsapp: sanitize(tailor.whatsapp),
    email: sanitize(tailor.email),
    isVerified: sanitize(tailor.is_verified) === '1' || sanitize(tailor.is_verified) === 1,
    quirk: sanitize(tailor.quirk),
    last_city: sanitize(tailor.last_city),
    last_country: sanitize(tailor.last_country),
    ...(profile ? {
      case_study_title: sanitize(profile.case_study_title),
      case_study_quote: sanitize(profile.case_study_quote),
      case_study_challenge: sanitize(profile.case_study_challenge),
      case_study_execution: sanitize(profile.case_study_execution),
      case_study_result: sanitize(profile.case_study_result),
      case_study_image: sanitize(profile.case_study_image),
      services_json: sanitize(profile.services_json),
      contacts_json: sanitize(profile.contacts_json),
    } : {}),
  }

  const stats = {
    total_likes: parseInt(sanitize(likesRes.rows[0]?.total_likes || 0), 10),
    total_clients: parseInt(sanitize(ordersRes.rows[0]?.total_clients || 0), 10),
  }

  return res.json({
    tailor: s,
    products: mapRows(productsRes),
    reviews: mapRows(reviewsRes),
    stats,
  })
}

export async function handleGetTailorConsoleData(client, res, params, currentUserId) {
  const [cOrders, cNegs, cProducts, cRevs] = await Promise.all([
    client.execute({
      sql: `SELECT o.*, u.first_name as customer_first_name, u.last_name as customer_last_name, u.username, u.whatsapp as customer_phone
            FROM orders o
            JOIN users u ON o.customer_id = u.id
            WHERE o.tailor_id = ?
            ORDER BY o.created_at DESC`,
      args: [currentUserId],
    }),
    client.execute({
      sql: `SELECT n.*, u.first_name as customer_first_name, u.last_name as customer_last_name, u.username, u.whatsapp as customer_phone
            FROM negotiations n
            JOIN users u ON n.customer_id = u.id
            WHERE n.tailor_id = ?
            ORDER BY n.created_at DESC`,
      args: [currentUserId],
    }),
    client.execute({
      sql: "SELECT p.*, c.name as categoryName FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.owner_id = ? ORDER BY p.id DESC",
      args: [currentUserId],
    }),
    client.execute({
      sql: "SELECT r.*, u.first_name, u.last_name, u.username, u.avatar as author_avatar FROM reviews r JOIN users u ON r.user_id = u.id WHERE r.product_id IN (SELECT id FROM products WHERE owner_id = ?) ORDER BY r.created_at DESC LIMIT 5",
      args: [currentUserId],
    }),
  ])

  return res.json({
    orders: mapRows(cOrders),
    negotiations: mapRows(cNegs),
    products: mapRows(cProducts),
    reviews: mapRows(cRevs),
  })
}

export async function handleGetInitialData(client, res, params, currentUserId) {
  // Public home data — categories, featured products, trending studios
  const [cats, featured, trending, studios] = await Promise.all([
    client.execute({
      sql: 'SELECT * FROM categories ORDER BY name ASC LIMIT 20',
      args: [],
    }),
    client.execute({
      sql: `SELECT p.*, c.name as categoryName FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            WHERE p.status = 'In Stock'
            ORDER BY p.likes_count DESC, p.created_at DESC
            LIMIT 12`,
      args: [],
    }),
    client.execute({
      sql: `SELECT p.*, c.name as categoryName FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            WHERE p.status = 'In Stock'
            ORDER BY p.created_at DESC
            LIMIT 12`,
      args: [],
    }),
    client.execute({
      sql: `SELECT u.id, u.username, u.first_name, u.last_name, u.avatar, u.gives, u.is_verified,
                   t.quirk, t.case_study_title, t.case_study_image
            FROM users u
            LEFT JOIN tailor_profiles t ON u.id = t.user_id
            WHERE u.user_type = 'supplier'
            ORDER BY u.profile_views DESC
            LIMIT 8`,
      args: [],
    }),
  ])

  const notifications = currentUserId !== 'guest'
    ? await client.execute({
        sql: 'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
        args: [currentUserId],
      })
    : { rows: [] }

  return res.json({
    categories: mapRows(cats),
    featured_products: mapRows(featured),
    trending_products: mapRows(trending),
    studios: mapRows(studios),
    notifications: mapRows(notifications),
    user: currentUserId !== 'guest'
      ? await client.execute({ sql: 'SELECT id, username, first_name, last_name, avatar, user_type FROM users WHERE id = ?', args: [currentUserId] }).then(r => r.rows[0] ? mapRows(r)[0] : null)
      : null,
  })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
