import { kv } from '@vercel/kv';

// Rate limit: 5 submissions per hour per IP
const RATE_LIMIT_WINDOW = 3600000; // 1 hour in ms
const RATE_LIMIT_MAX = 5;

export default async (req, res) => {
  // Check KV is configured
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    return res.status(503).json({ error: 'Signup storage is not configured. Please contact support.' });
  }

  // CORS Headers - minimal, no wildcard origin or credentials
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = req.headers['x-forwarded-for'] || 'unknown';
  const now = Date.now();

  // Rate limit check using KV sorted set
  const rateLimitKey = `ratelimit:${ip}`;
  const entries = await kv.zrange(rateLimitKey, 0, -1, { withScores: true });
  const recentEntries = entries.filter(
    ([, score]) => now - score < RATE_LIMIT_WINDOW
  );
  if (recentEntries.length >= RATE_LIMIT_MAX) {
    return res.status(429).json({ error: 'Too many submissions. Please try again in an hour.' });
  }

  // Parse body
  let body;
  try {
    body = typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
  } catch (e) {
    return res.status(400).json({ error: 'Invalid request body.' });
  }

  const { email, role } = body;

  // Validate required fields
  if (!email || !role) {
    return res.status(400).json({ error: 'Email and role are required.' });
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format.' });
  }

  // Validate role
  const validRoles = ['shopper', 'designer', 'tailor', 'other'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  // Check honeypot (bot-field should be empty)
  if (body.bot_field && body.bot_field.trim()) {
    return res.status(400).json({ error: 'Invalid submission.' });
  }

  // Check for duplicate email using KV set
  const emailExists = await kv.sismember('signups:emails', email);
  if (emailExists) {
    return res.status(409).json({ status: 'duplicate', error: 'This email has already been submitted.' });
  }

  // Add new signup
  const newSignup = {
    id: Date.now().toString(),
    email,
    role,
    submittedAt: new Date().toISOString(),
    ip: ip.substring(0, 50)
  };

  // Store in KV
  await kv.hset(`signup:${newSignup.id}`, newSignup);
  await kv.sadd('signups:emails', email);
  await kv.zadd(rateLimitKey, { [now]: now });
  await kv.expire(rateLimitKey, 3600); // Expire rate limit key after 1 hour

  // Respond with success
  return res.status(200).json({ status: 'success', data: newSignup });
};
