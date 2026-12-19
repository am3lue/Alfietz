/**
 * api/db.js
 * Alfietz API router — thin dispatcher that routes action-based POST requests
 * to modular action files.
 *
 * Auth: Dual-layer (Tausi optional, custom Turso session_tokens fallback)
 * Schema: Initialized via scripts/init-db.js and scripts/migrate.js (NOT on every request)
 */

import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import path from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')

dotenv.config({ path: path.resolve(projectRoot, '.env') })
dotenv.config({ path: path.resolve(projectRoot, '.env.local') })

import { resolveCurrentUserId, executeTurso, sanitize } from '../server/lib/auth.js'
import { checkRateLimit } from '../server/lib/rateLimit.js'
import { createHttpClient } from '../server/lib/db.js'

// ---- Action module imports ----
import * as authActions from '../server/actions/auth.js'
import * as productActions from '../server/actions/products.js'
import * as orderActions from '../server/actions/orders.js'
import * as chatActions from '../server/actions/chat.js'
import * as negotiationActions from '../server/actions/negotiations.js'
import * as userActions from '../server/actions/users.js'
import * as notificationActions from '../server/actions/notifications.js'
import * as reviewActions from '../server/actions/reviews.js'
import * as tailorActions from '../server/actions/tailor.js'
import * as searchActions from '../server/actions/search.js'
import * as likesActions from '../server/actions/likes.js'
import * as studioActions from '../server/actions/studio.js'
import * as tagActions from '../server/actions/tags.js'

const ALLOWED_ORIGINS = [
  'https://alfietz.shop',
  'https://alfietz.vercel.app',
  'https://alfietz-zeta.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
]

const resendApiKey = (process.env.RESEND_API_KEY || '').trim() || undefined

const publicActions = [
  'login', 'signup', 'request_password_reset', 'verify_reset_code', 'reset_password',
  'get_initial_data', 'search', 'get_product_details', 'get_tailor_details',
  'get_reviews', 'get_similar_products', 'get_product_tags', 'verify_session',
]

export default async function handler(req, res) {
  // ---- CORS ----
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  const origin = req.headers.origin
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, X-Heritage-Platform, X-Heritage-App-Key'
  )

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // ---- Resolve database config ----
  const url = process.env.TURSO_URL || process.env.VITE_TURSO_URL || 'file:local.db'
  const authToken = process.env.TURSO_AUTH_TOKEN || process.env.VITE_TURSO_AUTH_TOKEN || ''
  const needsToken = !url.startsWith('file:')

  if (!url || (needsToken && !authToken)) {
    return res.status(500).json({ error: 'Database configuration missing' })
  }

  const { action, params = {} } = req.body || {}

  if (!action) {
    return res.status(400).json({ error: 'Action is required. Raw SQL is disabled for security.' })
  }

  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
  const client = createHttpClient(url, authToken)

  // ---- Global rate limit: 100 requests per minute per IP ----
  const globalLimit = await checkRateLimit(client, `global:${ip}`, 100, 60)
  if (!globalLimit.allowed) {
    return res.status(429).json({
      error: `Too many requests. Please try again in ${globalLimit.reset} seconds.`,
    })
  }

  // ---- Auth: resolve currentUserId (dual-layer: Tausi + custom fallback) ----
  let currentUserId = 'guest'
  const authHeader = req.headers['authorization']
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1]
    currentUserId = await resolveCurrentUserId(token)
  }

  // ---- Require authentication for protected actions ----
  if (!publicActions.includes(action) && currentUserId === 'guest') {
    return res.status(401).json({ error: 'Authentication required for this action.' })
  }

  // ---- Dispatch to action modules ----
  try {
    switch (action) {
      // ---- Auth ----
      case 'login':
        return authActions.handleLogin(client, res, params, ip)

      case 'signup':
        return authActions.handleSignup(client, res, params, ip)

      case 'request_password_reset':
        return authActions.handleRequestPasswordReset(client, res, params)

      case 'verify_reset_code':
        return authActions.handleVerifyResetCode(client, res, params)

      case 'reset_password':
        return authActions.handleResetPassword(client, res, params, ip)

      // ---- Products ----
      case 'create_product':
        return productActions.handleCreateProduct(client, res, params, currentUserId)

      case 'update_product':
        return productActions.handleUpdateProduct(client, res, params, currentUserId)

      case 'delete_product':
        return productActions.handleDeleteProduct(client, res, params, currentUserId)

      case 'toggle_stock':
        return productActions.handleToggleStock(client, res, params, currentUserId)

      case 'increment_views':
        return productActions.handleIncrementViews(client, res, params, currentUserId)

      case 'get_similar_products':
        return productActions.handleGetSimilarProducts(client, res, params, currentUserId)

      case 'get_product_tags':
        return tagActions.handleGetProductTags(client, res, params)

      case 'get_product_details':
        return searchActions.handleGetProductDetails(client, res, params)

      // ---- Orders ----
      case 'create_order':
        return orderActions.handleCreateOrder(client, res, params, currentUserId)

      case 'update_order_status':
        return orderActions.handleUpdateOrderStatus(client, res, params, currentUserId)

      case 'get_orders':
        return orderActions.handleGetOrders(client, res, params, currentUserId)

      // ---- Chat ----
      case 'send_message':
        return chatActions.handleSendMessage(client, res, params, currentUserId)

      case 'get_messages':
        return chatActions.handleGetMessages(client, res, params, currentUserId)

      case 'mark_messages_read':
        return chatActions.handleMarkMessagesRead(client, res, params, currentUserId)

      case 'get_chats':
        return chatActions.handleGetChats(client, res, params, currentUserId)

      case 'check_new_messages':
        return chatActions.handleCheckNewMessages(client, res, params, currentUserId)

      // ---- Negotiations ----
      case 'create_negotiation':
        return negotiationActions.handleCreateNegotiation(client, res, params, currentUserId)

      case 'update_negotiation_status':
        return negotiationActions.handleUpdateNegotiationStatus(client, res, params, currentUserId)

      case 'get_negotiations':
        return negotiationActions.handleGetNegotiations(client, res, params, currentUserId)

      // ---- Users ----
      case 'update_profile':
        return userActions.handleUpdateProfile(client, res, params, currentUserId)

      case 'update_tailor_details':
        return userActions.handleUpdateTailorDetails(client, res, params, currentUserId)

      case 'get_user_by_id':
        return userActions.handleGetUserById(client, res, params)

      case 'update_role':
        return userActions.handleUpdateRole(client, res, params, currentUserId)

      // ---- Notifications ----
      case 'create_notification':
        return notificationActions.handleCreateNotification(client, res, params, currentUserId)

      // ---- Reviews ----
      case 'write_review':
        return reviewActions.handleWriteReview(client, res, params, currentUserId)

      case 'submit_app_review':
        return reviewActions.handleSubmitAppReview(client, res, params, currentUserId)

      case 'get_reviews':
        return reviewActions.handleGetReviews(client, res, params)

      // ---- Tailor / Studio ----
      case 'get_tailor_details':
        return tailorActions.handleGetTailorDetails(client, res, params)

      case 'get_tailor_console_data':
        return tailorActions.handleGetTailorConsoleData(client, res, params, currentUserId)

      case 'get_initial_data':
        return tailorActions.handleGetInitialData(client, res, params, currentUserId)

      case 'claim_studio':
        return studioActions.handleClaimStudio(client, res, params, currentUserId)

      case 'create_studio_project':
        return studioActions.handleCreateStudioProject(client, res, params, currentUserId)

      case 'update_studio_project':
        return studioActions.handleUpdateStudioProject(client, res, params, currentUserId)

      case 'delete_studio_project':
        return studioActions.handleDeleteStudioProject(client, res, params, currentUserId)

      case 'get_studio_projects':
        return studioActions.handleGetStudioProjects(client, res, params, currentUserId)

      case 'get_studio_completeness':
        return studioActions.handleGetStudioCompleteness(client, res, params, currentUserId)

      // ---- Search ----
      case 'search':
        return searchActions.handleSearch(client, res, params, currentUserId)

      case 'get_product_details':
        return searchActions.handleGetProductDetails(client, res, params, currentUserId)

      // ---- Likes ----
      case 'toggle_like':
        return likesActions.handleToggleLike(client, res, params, currentUserId)

      // ---- Misc ----
      case 'verify_session':
        return res.json({ valid: currentUserId !== 'guest', userId: currentUserId !== 'guest' ? currentUserId : null })

      case 'submit_feedback':
        await client.execute({
          sql: 'INSERT INTO feedback (user_id, message) VALUES (?, ?)',
          args: [currentUserId, params.message],
        })
        return res.json({ success: true })

      case 'confirm_location_update':
        await client.execute({
          sql: 'UPDATE users SET last_city = ?, last_country = ?, last_lat = ?, last_long = ? WHERE id = ?',
          args: [params.city, params.country, params.lat, params.lon, currentUserId],
        })
        return res.json({ success: true })

      default:
        return res.status(400).json({ error: `Unknown action: ${action}` })
    }
  } catch (e) {
    console.error(`[API] Action ${action} failed:`, e.message)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
