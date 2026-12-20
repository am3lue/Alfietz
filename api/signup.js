// Minimal signup endpoint for Vercel serverless functions.
// Zero external services — in-memory storage only; data resets on cold starts.

const ROLES = ['Shopper', 'Designer', 'Tailor', 'Other']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LIMIT = 5 // attempts per IP per hour

const signups = new Map()
const submissionCache = new Map()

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

  if (typeof body !== 'object' || body === null) {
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

  const now = Date.now()
  const recent = (submissionCache.get(ip) || []).filter((time) => now - time < 3600000)
  if (recent.length >= LIMIT) {
    return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
  }
  recent.push(now)
  submissionCache.set(ip, recent)

  if (signups.has(email)) {
    return res.status(409).json({ status: 'duplicate' })
  }

  signups.set(email, { email, role, submittedAt: new Date(now).toISOString() })

  return res.status(200).json({ status: 'success' })
}
