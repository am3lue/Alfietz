// Early-access signup endpoint backed by Turso (libSQL).
// Uses Turso's HTTP v2/pipeline API directly — no SDK or native dependency.
// Database stores only emails and their status: "old" (imported) or "new" (signed up).

const ROLES = ['Shopper', 'Designer', 'Tailor', 'Other']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LIMIT = 5 // attempts per IP per hour (in-memory, per serverless instance)
const WINDOW_MS = 60 * 60 * 1000

const EMAILS_TABLE = 'emails'
const submissionCache = new Map()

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
    const promise = execute(
      url,
      token,
      `CREATE TABLE IF NOT EXISTS ${EMAILS_TABLE} (
        email TEXT PRIMARY KEY,
        status TEXT NOT NULL CHECK (status IN ('old', 'new'))
      )`,
    )

    schemaState = { url, promise }
    promise.catch(() => {
      if (schemaState?.url === url && schemaState.promise === promise) schemaState = null
    })
  }

  return schemaState.promise
}

function checkRateLimit(ip) {
  const now = Date.now()
  const recent = (submissionCache.get(ip) || []).filter((time) => now - time < WINDOW_MS)
  if (recent.length >= LIMIT) {
    submissionCache.set(ip, recent)
    return false
  }
  recent.push(now)
  submissionCache.set(ip, recent)
  return true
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

    if (!checkRateLimit(ip)) {
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
    }

    // New emails are inserted as "new". If an imported "old" email signs up again,
    // promote it to "new". Already-"new" emails are duplicates.
    const inserted = await execute(
      url,
      token,
      `INSERT INTO ${EMAILS_TABLE} (email, status) VALUES (?, 'new')
       ON CONFLICT(email) DO UPDATE SET status = 'new'
       WHERE ${EMAILS_TABLE}.status = 'old'`,
      [email],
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
