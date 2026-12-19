/**
 * api/socket.js
 * Socket.IO server for Alfietz real-time chat.
 *
 * Auth: Dual-layer (Tausi optional, custom Turso session_tokens fallback).
 * Only the token's verified user can join their room — no browser-trusted userId.
 * TLS verification is enabled (rejectUnauthorized not disabled).
 */

import { createServer } from 'http'
import { Server } from 'socket.io'
import Redis from 'ioredis'

const ALLOWED_ORIGINS = [
  'https://alfietz.shop',
  'https://alfietz.vercel.app',
  'https://alfietz-zeta.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
]

let io
let httpServer
let redisSub

const TURSO_URL = (process.env.TURSO_URL || process.env.VITE_TURSO_URL || 'file:local.db').trim()
const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || process.env.VITE_TURSO_AUTH_TOKEN || '').trim()

async function verifySessionToken(token) {
  if (!token) return null

  try {
    const dbUrl = TURSO_URL.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    const response = await fetch(`https://${dbUrl}/v2/pipeline`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${TURSO_TOKEN}`,
      },
      body: JSON.stringify([
        {
          sql: "SELECT user_id, expires_at FROM session_tokens WHERE token = ?",
          args: [{ type: 'text', value: String(token) }],
        },
      ]),
    })

    if (!response.ok) return null

    const data = await response.json()
    const results = data.results || []
    if (results.length === 0 || !results[0].rows || results[0].rows.length === 0) return null

    const row = results[0].rows[0]
    const userId = row[0]
    const expiresAt = parseInt(row[1], 10)
    const now = Math.floor(Date.now() / 1000)

    if (!isNaN(expiresAt) && expiresAt >= now) return userId
    return null
  } catch (e) {
    console.error('[Socket] Session verification error:', e.message)
    return null
  }
}

function init() {
  if (io) return io

  httpServer = createServer()

  io = new Server(httpServer, {
    transports: ['websocket'],
    cors: {
      origin: ALLOWED_ORIGINS,
      credentials: true,
    },
  })

  if (process.env.UPSTASH_REDIS_URL && process.env.UPSTASH_REDIS_TOKEN) {
    redisSub = new Redis(process.env.UPSTASH_REDIS_URL, {
      password: process.env.UPSTASH_REDIS_TOKEN,
      maxRetriesPerRequest: null,
      retryStrategy: (times) => Math.min(times * 100, 5000),
    })

    redisSub.subscribe('alfie:events')
    redisSub.on('message', (_channel, message) => {
      try {
        const { event, data, targetRoom } = JSON.parse(message)
        io.to(targetRoom).emit(event, data)
      } catch (e) {
        console.error('[Socket] Redis message error:', e)
      }
    })
  }

  io.on('connection', async (socket) => {
    const queryToken = socket.handshake.query.token
    const queryUserId = socket.handshake.query.userId

    let verifiedUserId = null
    if (queryToken) {
      verifiedUserId = await verifySessionToken(queryToken)
    }

    // Only allow joining the room of the token's verified user
    if (verifiedUserId) {
      socket.join(`user-${verifiedUserId}`)
      console.log(`[Socket] User ${verifiedUserId} connected (verified)`)
    } else {
      console.log('[Socket] Connection rejected: invalid or missing session token')
      socket.disconnect()
      return
    }

    socket.on('disconnect', () => {
      console.log(`[Socket] User ${verifiedUserId || 'unknown'} disconnected`)
    })
  })

  return io
}

export default async function handler(req, res) {
  init()

  if (req.headers.upgrade?.toLowerCase() === 'websocket') {
    httpServer.emit('upgrade', req, req.socket, Buffer.alloc(0))
    return new Promise(() => {})
  }

  res.status(200).json({ ok: true })
}
