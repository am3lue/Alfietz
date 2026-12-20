// Vercel serverless function: POST /api/signup
// Stores email + role + timestamp in Upstash Redis (REST).
// Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel project settings.
// Nothing is stored in memory — data persists across serverless invocations.

const ROLES = ['Shopper', 'Designer', 'Tailor', 'Other']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LIMIT = 5 // signups per IP per hour

async function redis(commands) {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) throw new Error('storage-not-configured')
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  })
  if (!res.ok) throw new Error('storage-error')
  return await res.json()
}

export default async (req, res) => {
  // Minimal CORS
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  // Parse body
  let body
  try {
    body = typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}')
  } catch {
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

  const forwarded = req.headers['x-forwarded-for']
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim() || 'unknown'

  try {
    // Rate limit: INCR + EXPIRE ... NX in one pipeline call
    const rateKey = `alfietz:rate:${ip}`
    const rateResult = await redis([['INCR', rateKey], ['EXPIRE', rateKey, 3600, 'NX']])
    const count = Number(rateResult.result[0].result)
    if (count > LIMIT) {
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
    }

    // Duplicate detection: HSETNX returns 0 if field already exists
    const entry = JSON.stringify({ email, role, at: new Date().toISOString() })
    const dedupResult = await redis([['HSETNX', 'alfietz:signups', email, entry]])
    if (Number(dedupResult.result[0].result) === 0) {
      return res.status(409).json({ status: 'duplicate' })
    }

    return res.status(200).json({ status: 'success' })
  } catch (error) {
    const notConfigured = error instanceof Error && error.message === 'storage-not-configured'
    return res.status(503).json({
      error: notConfigured ? 'Signups are not switched on yet.' : 'We could not save your signup. Please try again.',
    })
  }
}
