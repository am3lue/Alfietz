/**
 * api/lib/rateLimit.js
 * Shared rate limiting helper.
 *
 * Uses Upstash Redis when available (one atomic INCR + expiry).
 * Falls back to Turso rate_limits table.
 */

import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import path from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..', '..')

dotenv.config({ path: path.resolve(projectRoot, '.env') })
dotenv.config({ path: path.resolve(projectRoot, '.env.local') })

const UPSTASH_REDIS_URL = process.env.UPSTASH_REDIS_URL || ''
const UPSTASH_REDIS_TOKEN = process.env.UPSTASH_REDIS_TOKEN || ''

let upstashRedis = null
if (UPSTASH_REDIS_URL && UPSTASH_REDIS_TOKEN) {
  try {
    const { Redis } = await import('@upstash/redis')
    upstashRedis = new Redis({
      url: UPSTASH_REDIS_URL,
      token: UPSTASH_REDIS_TOKEN,
      automaticDeserialization: false,
    })
  } catch {}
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

/**
 * Check rate limit for a key.
 *
 * @param {string} key - Rate limit key (e.g., `login:1.2.3.4`)
 * @param {number} limit - Max requests per window
 * @param {number} windowSeconds - Window size in seconds
 * @returns {Promise<{allowed: boolean, remaining: number, reset: number}>}
 */
export async function checkRateLimit(key, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000)

  // Layer 1: Upstash Redis (atomic INCR + expiry)
  if (upstashRedis) {
    try {
      const current = await upstashRedis.incr(key)
      if (current === 1) {
        await upstashRedis.expire(key, windowSeconds)
      }
      const remaining = Math.max(0, limit - current)
      return {
        allowed: current <= limit,
        remaining,
        reset: windowSeconds,
      }
    } catch {}
  }

  // Layer 2: Turso fallback
  try {
    await executeTurso("DELETE FROM rate_limits WHERE expires_at < ?", [now])

    await executeTurso(
      `INSERT INTO rate_limits (key, count, expires_at) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = count + 1`,
      [key, now + windowSeconds]
    )

    const res = await executeTurso("SELECT count, expires_at FROM rate_limits WHERE key = ?", [key])

    if (res.rows.length > 0) {
      const row = res.rows[0]
      const count = parseInt(row[0] ?? row.count, 10)
      const expiresAt = parseInt(row[1] ?? row.expires_at, 10)

      if (count > limit) {
        return { allowed: false, remaining: 0, reset: Math.max(0, expiresAt - now) }
      }

      return { allowed: true, remaining: limit - count }
    }

    return { allowed: true, remaining: limit - 1 }
  } catch (e) {
    console.error('[RateLimit] Turso fallback failed:', e.message)
    // Fail open on error
    return { allowed: true, remaining: limit, reset: windowSeconds }
  }
}
