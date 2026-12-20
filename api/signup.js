// Minimal signup endpoint for Vercel serverless functions
// Uses in-memory storage (no database required, no read-only filesystem issues)

// Rate limit: 5 submissions per hour per IP
const submissionCache = new Map();
// In-memory signup storage (data resets on cold start - acceptable for MVP)
const signups = [];

module.exports = async (req, res) => {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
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

  // Rate limit check
  const ipCache = submissionCache.get(ip) || [];
  const recentSubmissions = ipCache.filter(t => now - t < 3600000); // 1 hour
  if (recentSubmissions.length >= 5) {
    return res.status(429).json({ error: 'Too many submissions. Please try again in an hour.' });
  }

  // Add current submission timestamp
  ipCache.push(now);
  submissionCache.set(ip, ipCache);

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

  // Check for duplicate email
  const duplicate = signups.find(s => s.email === email);
  if (duplicate) {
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

  signups.push(newSignup);

  // Respond with success
  return res.status(200).json({ status: 'success', data: newSignup });
};
