/**
 * api/lib/auth.js
 * Shared session validation helper.
 *
 * Dual-layer auth:
 *  1. Tries Tausi.verifySession(token) if TAUSI_SECRET_KEY is configured
 *  2. Falls back to Turso session_tokens table (custom auth, zero external dep)
 *
 * Returns userId string or 'guest' if unauthenticated.
 */

import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import path from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..', '..')

dotenv.config({ path: path.resolve(projectRoot, '.env') })
dotenv.config({ path: path.resolve(projectRoot, '.env.local') })

const TAUSI_SECRET_KEY = process.env.TAUSI_SECRET_KEY || ''
const TAUSI_URL = process.env.TAUSI_URL || 'https://auth.tausi.app'

let tausi = null
if (TAUSI_SECRET_KEY) {
  try {
    // Lazy import — only loaded if secret key is configured
    const { TausiBackend } = await import('@tausi-auth/node')
    tausi = new TausiBackend({
      baseUrl: TAUSI_URL,
      secretKey: TAUSI_SECRET_KEY,
    })
  } catch (e) {
    // Tausi not installed or misconfigured — custom auth still works
    console.log('[Auth] Tausi unavailable, using custom session fallback')
  }
}

const TURSO_URL = (process.env.TURSO_URL || process.env.VITE_TURSO_URL || 'file:local.db').trim()
const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || process.env.VITE_TURSO_AUTH_TOKEN || '').trim()

const dbUrl = TURSO_URL.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')

async function executeTurso(sql, args = []) {
  const typedArgs = args.map((a) => {
    if (a == null) return { type: 'null', value: null }
    if (typeof a === 'number' || typeof a === 'bigint') return { type: 'integer', value: String(a) }
    return { type: 'text', value: String(a) }
  })

  const response = await fetch(`https://${dbUrl}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TURSO_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [{ type: 'execute', stmt: { sql, args: typedArgs } }],
    }),
  })

  if (!response.ok) {
    throw new Error(`DB HTTP ${response.status}: ${await response.text()}`)
  }

  const data = await response.json()
  const result = data.results?.[0]?.response?.result
  if (!result) {
    // libSQL returns errors at results[0].error, not results[0].response.error
    const err = data.results?.[0]?.error ?? data.results?.[0]?.response?.error
    throw new Error(err?.message || 'Unknown database error')
  }

  const rows = (result.rows || []).map((row) => row.map((cell) => cell?.value ?? cell))
  return { rows, columns: result.columns || [], rowsAffected: result.affected_row_count ?? 0 }
}

const sanitize = (val) => (typeof val === 'bigint' ? val.toString() : val)

/**
 * Resolve the authenticated user ID from a Bearer token.
 * Dual-layer: Tausi first, then custom Turso session_tokens fallback.
 *
 * @param {string|null} token - Bearer token from Authorization header
 * @returns {Promise<string>} userId or 'guest'
 */
export async function resolveCurrentUserId(token) {
  if (!token) return 'guest'

  // Layer 1: Tausi (optional, if configured)
  if (tausi) {
    try {
      const result = await tausi.verifySession(token)
      if (result) return result.user.id
    } catch (e) {
      // Tausi error — fall through to custom fallback
    }
  }

  // Layer 2: Custom Turso session_tokens (zero external dependency)
  try {
    const sessionRes = await executeTurso(
      'SELECT user_id, expires_at FROM session_tokens WHERE token = ?',
      [token]
    )

    if (sessionRes.rows.length > 0) {
      const row = sessionRes.rows[0]
      const userId = sanitize(row[0])
      const expiresAt = parseInt(sanitize(row[1]), 10)
      const now = Math.floor(Date.now() / 1000)

      if (!isNaN(expiresAt) && expiresAt >= now) {
        return userId
      }

      // Token expired — cleanup
      await executeTurso('DELETE FROM session_tokens WHERE token = ?', [token])
    }
  } catch (e) {
    console.error('[Auth] Custom session lookup failed:', e.message)
  }

  return 'guest'
}

export { executeTurso, sanitize }
