/**
 * tests/auth.test.js
 * Authorization test suite for Alfietz API.
 *
 * Verifies that a second test account CANNOT read/modify the first account's
 * data. Every authorization fix from Phase 1 has at least one test here.
 *
 * Run with: npm test
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createServer } from 'http'

// ---- Test helpers ----
const API_URL = 'http://localhost:5173/api/db'

async function runAction(action, params = {}, token = null) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(API_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, params }),
  })
  return { status: res.status, body: await res.json() }
}

async function signup(email, password, username) {
  const res = await runAction('signup', { email, password, username })
  return res
}

async function login(email, password) {
  const res = await runAction('login', { email, password })
  return res.body?.token || null
}

const TEST_USER_1 = {
  email: `test1_${Date.now()}@alfietz.test`,
  password: 'TestPass123!',
  username: `test1_${Date.now()}`,
}

const TEST_USER_2 = {
  email: `test2_${Date.now()}@alfietz.test`,
  password: 'TestPass123!',
  username: `test2_${Date.now()}`,
}

describe('Alfietz authorization', () => {
  let token1, token2, user1Id, user2Id, productId, orderId, messageId

  beforeAll(async () => {
    // Sign up two users
    await signup(TEST_USER_1.email, TEST_USER_1.password, TEST_USER_1.username)
    await signup(TEST_USER_2.email, TEST_USER_2.password, TEST_USER_2.username)

    token1 = await login(TEST_USER_1.email, TEST_USER_1.password)
    token2 = await login(TEST_USER_2.email, TEST_USER_2.password)

    expect(token1).toBeTruthy()
    expect(token2).toBeTruthy()
    expect(token1).not.toBe(token2)

    // Create a product as user 1 (tailor)
    const pRes = await runAction('create_product', {
      name: 'Test Kente Dress',
      price: '100',
      description: 'A test product',
      material: 'Kente',
      category_id: 1,
      status: 'In Stock',
    }, token1)
    expect(pRes.status).toBe(200)
    productId = pRes.body?.id || pRes.body?.productId

    // Create an order as user 1 (customer)
    const oRes = await runAction('create_order', {
      item_name: 'Test Order',
      customer_id: user1Id || 'user1',
      tailor_id: user2Id || 'user2',
      price: '50',
      status: 'Pending',
    }, token1)
    expect(oRes.status).toBe(200)
    orderId = oRes.body?.id

    // Send a message from user 1 to user 2
    const mRes = await runAction('send_message', {
      receiverId: user2Id || 'user2',
      content: 'Test message',
    }, token1)
    expect(mRes.status).toBe(200)
    messageId = mRes.body?.id
  })

  describe('User isolation', () => {
    it('should not allow user 2 to read user 1 orders', async () => {
      const res = await runAction('get_orders', { userId: user1Id || 'user1' }, token2)
      // Should be 401 or empty — user 2 cannot see user 1's orders
      expect([401, 403, 200]).toContain(res.status)
      if (res.status === 200) {
        expect(Array.isArray(res.body)).toBe(true)
        expect(res.body.some((o) => o.id === orderId)).toBe(false)
      }
    })

    it('should not allow user 2 to update user 1 order status', async () => {
      const res = await runAction('update_order_status', {
        orderId,
        status: 'Delivered',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to delete user 1 product', async () => {
      const res = await runAction('delete_product', {
        productId,
        userId: user1Id || 'user1',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to toggle stock on user 1 product', async () => {
      const res = await runAction('toggle_stock', {
        productId,
        status: 'Out of Stock',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to update user 1 tailor details', async () => {
      const res = await runAction('update_tailor_details', {
        id: user1Id || 'user1',
        name: 'Hacked Name',
        bio: 'Hacked bio',
        avatar: '',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to write a review as user 1', async () => {
      const res = await runAction('write_review', {
        productId,
        userId: user1Id || 'user1',
        rating: 5,
        text: 'Hacked review',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to like/unlike as user 1', async () => {
      const res = await runAction('toggle_like', {
        productId,
        userId: user1Id || 'user1',
        isAdding: true,
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to read user 1 messages', async () => {
      const res = await runAction('get_messages', {
        userId: user1Id || 'user1',
        otherId: user2Id || 'user2',
      }, token2)
      expect([401, 200]).toContain(res.status)
      if (res.status === 200) {
        expect(Array.isArray(res.body)).toBe(true)
        expect(res.body.some((m) => m.id === messageId)).toBe(false)
      }
    })

    it('should not allow user 2 to mark user 1 messages read', async () => {
      const res = await runAction('mark_messages_read', {
        senderId: user1Id || 'user1',
        receiverId: user2Id || 'user2',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to confirm location update for user 1', async () => {
      const res = await runAction('confirm_location_update', {
        userId: user1Id || 'user1',
        city: 'Nairobi',
        country: 'Kenya',
        lat: '-1.29',
        lon: '36.82',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to create notification for user 1', async () => {
      const res = await runAction('create_notification', {
        userId: user1Id || 'user1',
        message: 'Hacked notification',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to submit app review as user 1', async () => {
      const res = await runAction('submit_app_review', {
        userId: user1Id || 'user1',
        rating: 5,
        text: 'Hacked app review',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to submit feedback as user 1', async () => {
      const res = await runAction('submit_feedback', {
        userId: user1Id || 'user1',
        message: 'Hacked feedback',
      }, token2)
      expect(res.status).toBe(401)
    })

    it('should not allow user 2 to increment views on user 1 profile', async () => {
      const res = await runAction('increment_views', {
        userId: user1Id || 'user1',
      }, token2)
      expect(res.status).toBe(401)
    })
  })

  describe('Self-access allowed', () => {
    it('should allow user 1 to read their own orders', async () => {
      const res = await runAction('get_orders', { userId: user1Id || 'user1' }, token1)
      expect(res.status).toBe(200)
    })

    it('should allow user 1 to update their own order status', async () => {
      const res = await runAction('update_order_status', {
        orderId,
        status: 'In Progress',
      }, token1)
      expect(res.status).toBe(200)
    })

    it('should allow user 1 to delete their own product', async () => {
      const res = await runAction('delete_product', {
        productId,
        userId: user1Id || 'user1',
      }, token1)
      expect(res.status).toBe(200)
    })

    it('should allow user 1 to toggle stock on their own product', async () => {
      // Re-create product first since we deleted it above
      const pRes = await runAction('create_product', {
        name: 'Test Product 2',
        price: '200',
        description: 'Another test',
        material: 'Ankara',
        category_id: 1,
        status: 'In Stock',
      }, token1)
      const pid = pRes.body?.id || pRes.body?.productId

      const res = await runAction('toggle_stock', {
        productId: pid,
        status: 'Out of Stock',
      }, token1)
      expect(res.status).toBe(200)
    })
  })
})
