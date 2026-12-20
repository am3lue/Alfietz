// Minimal signup endpoint for Vercel serverless functions
// Zero external services — in-memory storage only.
// Note: data resets on serverless cold starts (Vercel recycles instances).
// For production persistence, add UPSTASH_REDIS_REST_URL / TOKEN later.

const ROLES = ['Shopper', 'Designer', 'Tailor', 'Other']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LIMIT = 5 // signups per IP per hour

// In-memory stores (reset on cold start)
const signups = []
const submissionCache = new Map()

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

  // Rate limit check (in-memory, per hour)
  const now = Date.now()
  const ipCache = submissionCache.get(ip) || []
  const recent = ipCache.filter(t => now - t < 3600000)
  if (recent.length >= LIMIT) {
    return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
  }
  ipCache.push(now)
  submissionCache.set(ip, ipCache)

  // Duplicate check (in-memory)
  const duplicate = signups.find(s => s.email === email)
  if (duplicate) {
    return res.status(409).json({ status: 'duplicate' })
  }

  // Store signup
  const newSignup = { id: Date.now().toString(), email, role, submittedAt: new Date().toISOString(), ip: ip.substring(0, 50) }
  signups.push(newSignup)

  return res.status(200).json({ status: 'success', data: newSignup })
}
