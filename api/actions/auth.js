/**
 * api/actions/auth.js
 * Authentication actions: login, signup, password reset.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'
import { checkRateLimit } from '../lib/rateLimit.js'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'

const RESEND_API_KEY = process.env.RESEND_API_KEY || ''

export async function handleLogin(client, res, params, ip) {
  const authLimit = await checkRateLimit(client, `login:${ip}`, 10, 900)
  if (!authLimit.allowed) {
    return res.status(429).json({
      error: `Too many login attempts. Please try again in ${Math.ceil(authLimit.reset / 60)} minutes.`,
    })
  }

  const loginRes = await client.execute({ sql: 'SELECT * FROM users WHERE email = ?', args: [params.email] })
  if (loginRes.rows.length === 0) {
    return res.status(401).json({ error: 'Invalid email or password' })
  }

  const user = loginRes.rows[0]
  const passMatch = await bcrypt.compare(params.password, sanitize(user.password))
  if (!passMatch) {
    return res.status(401).json({ error: 'Invalid email or password' })
  }

  const userObj = {}
  loginRes.columns.forEach((col, i) => { if (col !== 'password') userObj[col] = sanitize(user[i]) })

  const sessionToken = crypto.randomUUID()
  const sessionExpires = Math.floor(Date.now() / 1000) + 86400 * 7 // 7 days
  await client.execute({
    sql: 'INSERT INTO session_tokens (token, user_id, expires_at) VALUES (?, ?, ?)',
    args: [sessionToken, userObj.id, sessionExpires],
  })

  const trackData = await trackSession(client, userObj.id, ip, res.req)

  return res.json({
    user: userObj,
    token: sessionToken,
    locationUpdate: trackData.locationChanged ? {
      city: trackData.city, country: trackData.country, lat: trackData.lat, lon: trackData.lon,
    } : null,
  })
}

export async function handleSignup(client, res, params, ip) {
  const signupLimit = await checkRateLimit(client, `signup:${ip}`, 5, 3600)
  if (!signupLimit.allowed) {
    return res.status(429).json({
      error: `Too many signup attempts. Please try again in ${Math.ceil(signupLimit.reset / 60)} minutes.`,
    })
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(params.username)) {
    return res.status(400).json({
      error: 'Username can only contain letters, numbers, underscores, and hyphens.',
    })
  }

  const exists = await client.execute({
    sql: 'SELECT id FROM users WHERE email = ? OR username = ?',
    args: [params.email, params.username],
  })
  if (exists.rows.length > 0) {
    return res.status(400).json({ error: 'Email or username already taken' })
  }

  const passwordHash = await bcrypt.hash(params.password, 10)
  const userId = crypto.randomUUID()

  await client.execute({
    sql: `INSERT INTO users (id, username, email, password, user_type, theme)
          VALUES (?, ?, ?, ?, 'buyer', 'dark')`,
    args: [userId, params.username, params.email, passwordHash],
  })

  const sessionToken = crypto.randomUUID()
  const sessionExpires = Math.floor(Date.now() / 1000) + 86400 * 7
  await client.execute({
    sql: 'INSERT INTO session_tokens (token, user_id, expires_at) VALUES (?, ?, ?)',
    args: [sessionToken, userId, sessionExpires],
  })

  const trackData = await trackSession(client, userId, ip, res.req)

  return res.json({
    user: { id: userId, username: params.username, email: params.email, user_type: 'buyer', theme: 'dark' },
    token: sessionToken,
    locationUpdate: trackData.locationChanged ? {
      city: trackData.city, country: trackData.country, lat: trackData.lat, lon: trackData.lon,
    } : null,
  })
}

export async function handleRequestPasswordReset(client, res, params) {
  // Return same message whether or not email exists (prevents email enumeration)
  const email = params.email

  // Check if email exists (internally, but don't reveal)
  const userRes = await client.execute({ sql: 'SELECT id FROM users WHERE email = ?', args: [email] })

  if (userRes.rows.length > 0) {
    const code = Math.floor(100000 + Math.random() * 900000).toString()
    const expiresAt = Math.floor(Date.now() / 1000) + 600 // 10 minutes

    await client.execute({
      sql: `INSERT INTO verification_codes (email, code, expires_at) VALUES (?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at`,
      args: [email, code, expiresAt],
    })

    // In production, send email via Resend here
    console.log(`[Auth] Reset code for ${email}: ${code}`)
  }

  // Always return the same message
  return res.json({ message: 'If an account exists for this email, a reset code has been sent.' })
}

export async function handleVerifyResetCode(client, res, params) {
  const codeRes = await client.execute({
    sql: "SELECT code, expires_at FROM verification_codes WHERE email = ?",
    args: [params.email],
  })

  if (codeRes.rows.length === 0) {
    return res.status(400).json({ error: 'No verification code found for this email.' })
  }

  const stored = codeRes.rows[0]
  const now = Math.floor(Date.now() / 1000)

  if (parseInt(stored.expires_at, 10) < now) {
    return res.status(400).json({ error: 'Verification code has expired.' })
  }

  if (stored.code !== params.code) {
    return res.status(400).json({ error: 'Invalid verification code.' })
  }

  return res.json({ message: 'Code verified. You can now reset your password.' })
}

export async function handleResetPassword(client, res, params, ip) {
  const resetLimit = await checkRateLimit(client, `reset:${ip}`, 3, 3600)
  if (!resetLimit.allowed) {
    return res.status(429).json({ error: 'Too many password reset attempts. Please try again later.' })
  }

  const codeRes = await client.execute({
    sql: "SELECT code, expires_at FROM verification_codes WHERE email = ?",
    args: [params.email],
  })

  if (codeRes.rows.length === 0) {
    return res.status(400).json({ error: 'No verification code found for this email.' })
  }

  const stored = codeRes.rows[0]
  const now = Math.floor(Date.now() / 1000)

  if (parseInt(stored.expires_at, 10) < now) {
    return res.status(400).json({ error: 'Verification code has expired.' })
  }

  if (stored.code !== params.code) {
    return res.status(400).json({ error: 'Invalid verification code.' })
  }

  const passwordHash = await bcrypt.hash(params.newPassword, 10)

  await client.execute({
    sql: 'UPDATE users SET password = ? WHERE email = ?',
    args: [passwordHash, params.email],
  })

  await client.execute({
    sql: 'DELETE FROM verification_codes WHERE email = ?',
    args: [params.email],
  })

  return res.json({ message: 'Password has been reset successfully.' })
}

// ---- Session tracking (shared) ----

async function trackSession(client, userId, ip, req) {
  try {
    const ua = req.headers['user-agent'] || ''
    const city = req.headers['x-vercel-ip-city'] || 'Unknown'
    const region = req.headers['x-vercel-ip-country-region'] || 'Unknown'
    const country = req.headers['x-vercel-ip-country'] || 'Unknown'
    const lat = req.headers['x-vercel-ip-latitude'] || '0'
    const lon = req.headers['x-vercel-ip-longitude'] || '0'

    await client.execute({
      sql: `INSERT INTO login_history (user_id, ip_address, user_agent, device_name, city, region, country, latitude, longitude)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [userId, ip, ua, 'Web Browser', city, region, country, lat, lon],
    })

    return { locationChanged: false, city, country, lat, lon }
  } catch (e) {
    console.error('Session tracking failed:', e)
    return { locationChanged: false }
  }
}
