/**
 * api/lib/events.js
 * Optional real-time event publisher (Redis pub/sub).
 *
 * Used by chat and negotiation actions to notify users via Socket.IO.
 * If Redis is not configured, events are silently dropped.
 */

import { Redis as UpstashRedis } from '@upstash/redis'

const UPSTASH_REDIS_URL = process.env.UPSTASH_REDIS_URL || ''
const UPSTASH_REDIS_TOKEN = process.env.UPSTASH_REDIS_TOKEN || ''

let redis = null
if (UPSTASH_REDIS_URL && UPSTASH_REDIS_TOKEN) {
  try {
    redis = new UpstashRedis({
      url: UPSTASH_REDIS_URL,
      token: UPSTASH_REDIS_TOKEN,
      automaticDeserialization: false,
    })
  } catch {}
}

export async function publishEvent(event, data, targetRoom) {
  if (!redis) return

  try {
    await redis.publish('alfie:events', JSON.stringify({ event, data, targetRoom }))
  } catch (e) {
    console.error('[Publish] Error:', e.message)
  }
}
