// Early-access signup endpoint backed by Turso (libSQL).
// Uses Turso's HTTP v2/pipeline API directly — no SDK or native dependency.

import { createHash } from 'node:crypto'

const ROLES = ['Shopper', 'Designer', 'Tailor', 'Other']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LIMIT = 5 // attempts per IP per hour
const WINDOW_SECONDS = 60 * 60

const SIGNUPS_TABLE = 'early_access_signups'
const RATE_LIMITS_TABLE = 'early_access_rate_limits'

function getConfig() {
  const rawUrl = (process.env.TURSO_URL || process.env.TURSO_DATABASE_URL || '').trim()
  const token = (process.env.TURSO_AUTH_TOKEN || '').trim()

  let url = rawUrl
  if (url.startsWith('libsql://')) url = `https://${url.slice('libsql://'.length)}`
  else if (url.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
    url = `https://${url.slice('http://'.length)}`
  }
  url = url.replace(/\/+$/, '')

  return { url, token }
}

async function execute(url, token, sql, args = []) {
  const typedArgs = args.map((arg) => {
    if (arg == null) return { type: 'null', value: null }
    if (typeof arg === 'number' || typeof arg === 'bigint') return { type: 'integer', value: String(arg) }
    return { type: 'text', value: String(arg) }
  })

  const response = await fetch(`${url}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [{ type: 'execute', stmt: { sql, args: typedArgs } }],
    }),
    signal: AbortSignal.timeout(8000),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Turso HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`)
  }

  const data = await response.json()
  const first = data.results?.[0]
  if (first?.type === 'error') {
    throw new Error(first.error?.message || 'Turso request failed')
  }

  const pipelineResponse = first?.response
  if (pipelineResponse?.type === 'error') {
    throw new Error(pipelineResponse.error?.message || 'Turso request failed')
  }

  const result = pipelineResponse?.result
  if (!result) {
    throw new Error(pipelineResponse?.error?.message || 'Unknown Turso response')
  }

  const rawCols = result.cols || result.columns || []
  const columns = rawCols.map((col) => (typeof col === 'object' ? col.name : col))
  const rows = (result.rows || []).map((row) => {
    const vals = row.map((cell) => (cell && typeof cell === 'object' && 'value' in cell ? cell.value : cell))
    const record = {}
    columns.forEach((col, index) => {
      record[col] = vals[index]
    })
    return record
  })

  return {
    rows,
    rowsAffected: Number(result.affected_row_count ?? result.rowsAffected ?? 0),
  }
}

let schemaState = null

function ensureSchema(url, token) {
  if (schemaState?.url !== url) {
    const promise = (async () => {
      await execute(
        url,
        token,
        `CREATE TABLE IF NOT EXISTS ${SIGNUPS_TABLE} (
          email TEXT PRIMARY KEY,
          role TEXT NOT NULL,
          submitted_at TEXT NOT NULL
        )`,
      )
      await execute(
        url,
        token,
        `CREATE TABLE IF NOT EXISTS ${RATE_LIMITS_TABLE} (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          expires_at INTEGER NOT NULL
        )`,
      )
      await execute(
        url,
        token,
        `CREATE INDEX IF NOT EXISTS idx_${RATE_LIMITS_TABLE}_expires
          ON ${RATE_LIMITS_TABLE} (expires_at)`,
      )
    })()

    schemaState = { url, promise }
    promise.catch(() => {
      if (schemaState?.url === url && schemaState.promise === promise) schemaState = null
    })
  }

  return schemaState.promise
}

function rateLimitKey(ip) {
  const salt = process.env.SIGNUP_HASH_SALT || 'alfietz-signup'
  return `signup:${createHash('sha256').update(`${salt}:${ip}`).digest('hex')}`
}

async function checkRateLimit(url, token, ip) {
  const now = Math.floor(Date.now() / 1000)
  const expiresAt = now + WINDOW_SECONDS

  await execute(url, token, `DELETE FROM ${RATE_LIMITS_TABLE} WHERE expires_at <= ?`, [now])

  const result = await execute(
    url,
    token,
    `INSERT INTO ${RATE_LIMITS_TABLE} (key, count, expires_at)
     VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
       expires_at = CASE WHEN expires_at <= ? THEN ? ELSE expires_at END
     RETURNING count`,
    [rateLimitKey(ip), expiresAt, now, now, expiresAt],
  )

  return Number(result.rows[0]?.count ?? 0) <= LIMIT
}

export default async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  let body
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body ?? {})
  } catch {
    return res.status(400).json({ error: 'Invalid request.' })
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return res.status(400).json({ error: 'Invalid request.' })
  }

  // Honeypot: real visitors never fill this field. Pretend success so bots learn nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return res.status(200).json({ status: 'success' })
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = typeof body.role === 'string' ? body.role : ''

  if (!EMAIL.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'Please enter a valid email address.' })
  }
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: 'Please choose a role.' })
  }

  const { url, token } = getConfig()
  if (!url || !token) {
    console.error('Signup database is not configured: set TURSO_URL and TURSO_AUTH_TOKEN.')
    return res.status(503).json({ error: 'Signups are temporarily unavailable. Please try again shortly.' })
  }

  try {
    await ensureSchema(url, token)

    const forwarded = req.headers?.['x-forwarded-for']
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim() || 'unknown'

    if (!(await checkRateLimit(url, token, ip))) {
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
    }

    const inserted = await execute(
      url,
      token,
      `INSERT INTO ${SIGNUPS_TABLE} (email, role, submitted_at)
       VALUES (?, ?, ?)
       ON CONFLICT(email) DO NOTHING`,
      [email, role, new Date().toISOString()],
    )

    if (inserted.rowsAffected === 0) {
      return res.status(409).json({ status: 'duplicate' })
    }

    return res.status(200).json({ status: 'success' })
  } catch (error) {
    console.error('Signup database error:', error instanceof Error ? error.message : String(error))
    return res.status(503).json({ error: 'Signups are temporarily unavailable. Please try again shortly.' })
  }
}
