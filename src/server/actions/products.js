/**
 * api/actions/products.js
 * Product actions: create, update, delete, toggle_stock, increment_views,
 * get_similar_products (Thread ranking).
 */

import { sanitize } from '../lib/auth.js'
import { decodeId } from '../utils/id.js'
import {
  normalizeTags,
  parseTagsJson,
  serializeTags,
  tagKey,
} from '../lib/tags.js'

export async function handleCreateProduct(client, res, params, currentUserId) {
  const tags = normalizeTags(params.tags ?? params.tags_json ?? params.tagsJson)
  const variants = normalizeVariants(resolveVariantsInput(params))
  const sql = `INSERT INTO products (name, price, description, material, image, category_id, owner_id, status, variants_json, gallery_json, tags_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  const args = [
    params.name, params.price, params.description, params.material, params.image,
    params.category_id, currentUserId, params.status || 'In Stock',
    JSON.stringify(variants), JSON.stringify(params.gallery || []),
    serializeTags(tags), new Date().toISOString(),
  ]

  const result = await client.execute({ sql, args })
  const productId = result.lastInsertRowid

  if (productId != null) {
    await syncProductTags(client, productId, tags)
  }

  return res.json({ success: true, id: sanitize(productId), tags, variants })
}

export async function handleUpdateProduct(client, res, params, currentUserId) {
  const id = resolveProductId(params.id ?? params.productId)

  const hasTags = params.tags !== undefined || params.tags_json !== undefined || params.tagsJson !== undefined
  const tags = hasTags
    ? normalizeTags(params.tags ?? params.tags_json ?? params.tagsJson)
    : null

  const hasVariants = params.variants !== undefined
    || params.variants_json !== undefined
    || params.variantsJson !== undefined
    || params.colors !== undefined
  const variants = hasVariants ? normalizeVariants(resolveVariantsInput(params)) : null

  let sql = `UPDATE products SET name = ?, price = ?, description = ?, material = ?, image = ?,
             category_id = ?, status = ?`
  const args = [
    params.name, params.price, params.description, params.material, params.image,
    params.category_id, params.status,
  ]

  if (hasVariants) {
    sql += `, variants_json = ?`
    args.push(JSON.stringify(variants))
  }

  sql += `, gallery_json = ?`
  args.push(JSON.stringify(params.gallery || []))

  if (hasTags) {
    sql += `, tags_json = ?`
    args.push(serializeTags(tags))
  }

  sql += ` WHERE id = ? AND owner_id = ?`
  args.push(id, currentUserId)

  const result = await client.execute({ sql, args })
  if (result.rowsAffected === 0) {
    return res.status(403).json({ error: 'Not authorized to update this product' })
  }

  if (hasTags) {
    await syncProductTags(client, id, tags)
  }

  return res.json({ success: true, tags: tags || undefined, variants: variants || undefined })
}

/**
 * Pick variant input from any supported payload shape. New clients send
 * `variants` (matrix rows); legacy editors still send `colors`.
 */
function resolveVariantsInput(params = {}) {
  if (params.variants !== undefined) return params.variants
  if (params.variants_json !== undefined) return params.variants_json
  if (params.variantsJson !== undefined) return params.variantsJson
  if (params.colors !== undefined) return params.colors
  return []
}

/**
 * Normalise product variants to the canonical Try Room shape:
 *   { fabric, color, size, image, price_adjustment, stock }
 *
 * Legacy colour-only rows ({ hex, name, image, inStock }) are accepted and
 * keep `hex` / `inStock` so older products continue to render correctly.
 */
export function normalizeVariants(input) {
  let list = input
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list)
    } catch {
      list = []
    }
  }
  if (!Array.isArray(list)) return []

  const text = (value) => (value === null || value === undefined ? '' : String(value).trim())
  const out = []

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue

    const priceRaw = raw.price_adjustment ?? raw.priceAdjustment ?? raw.price_adj ?? 0
    const priceNumber = Number(priceRaw)

    const stockRaw = raw.stock ?? raw.quantity ?? raw.inventory
    let stock = null
    if (stockRaw !== null && stockRaw !== undefined && stockRaw !== '') {
      const n = Number(stockRaw)
      if (Number.isFinite(n)) stock = Math.max(0, Math.floor(n))
    }

    const variant = {
      fabric: text(raw.fabric ?? raw.fabricName ?? raw.material),
      color: text(raw.color ?? raw.colour ?? raw.name),
      size: text(raw.size ?? raw.size_label),
      image: text(raw.image ?? raw.image_url ?? raw.img),
      price_adjustment: Number.isFinite(priceNumber) ? priceNumber : 0,
      stock,
    }

    const hex = text(raw.hex ?? raw.color_hex ?? raw.swatch ?? raw.colorCode)
    if (hex) variant.hex = hex

    const inStockRaw = raw.inStock ?? raw.in_stock
    if (inStockRaw !== undefined && inStockRaw !== null) {
      variant.inStock = typeof inStockRaw === 'string'
        ? !['false', '0', 'no', 'out'].includes(inStockRaw.trim().toLowerCase())
        : Boolean(inStockRaw)
    }

    out.push(variant)
  }

  return out
}

export async function handleDeleteProduct(client, res, params, currentUserId) {
  const id = resolveProductId(params.productId ?? params.id)

  await client.execute({ sql: 'DELETE FROM favorites WHERE product_id = ?', args: [id] })
  await client.execute({ sql: 'DELETE FROM reviews WHERE product_id = ?', args: [id] })

  const result = await client.execute({
    sql: 'DELETE FROM products WHERE id = ? AND owner_id = ?',
    args: [id, currentUserId],
  })

  if (result.rowsAffected === 0) {
    return res.status(403).json({ error: 'Not authorized to delete this product' })
  }

  try {
    await client.execute({ sql: 'DELETE FROM product_tags WHERE product_id = ?', args: [id] })
  } catch (e) {
    console.warn('[Products] product_tags cleanup skipped:', e.message)
  }

  return res.json({ success: true })
}

export async function handleToggleStock(client, res, params, currentUserId) {
  const id = resolveProductId(params.productId ?? params.id)

  const result = await client.execute({
    sql: 'UPDATE products SET status = ? WHERE id = ? AND owner_id = ?',
    args: [params.status, id, currentUserId],
  })

  if (result.rowsAffected === 0) {
    return res.status(403).json({ error: 'Not authorized to toggle stock on this product' })
  }

  return res.json({ success: true })
}

export async function handleIncrementViews(client, res, params, currentUserId) {
  // Only the profile owner can increment their own views via this action.
  // Public page views should use a separate, unauthenticated endpoint.
  if (params.userId !== currentUserId && currentUserId !== 'guest') {
    return res.status(403).json({ error: 'Not authorized to increment views for this user' })
  }

  await client.execute({
    sql: "UPDATE users SET profile_views = profile_views + 1 WHERE id = ?",
    args: [currentUserId],
  })

  return res.json({ success: true })
}

/**
 * "Designs like yours" / Thread ranking.
 *
 * Ranking: shared tags (desc) -> likes (desc) -> recency (desc).
 * Guests get trending designs; signed-in users additionally get affinity
 * from their liked products and recently viewed products.
 */
export async function handleGetSimilarProducts(client, res, params, currentUserId = 'guest') {
  const sourceId = resolveProductId(params.productId)
  const limit = Math.min(Math.max(parseInt(params.limit, 10) || 10, 1), 24)

  // ---- Load source product (category + tags) ----
  let source = null
  if (sourceId != null) {
    try {
      const sourceRes = await client.execute({
        sql: 'SELECT id, category_id, tags_json FROM products WHERE id = ?',
        args: [sourceId],
      })
      if (sourceRes.rows.length > 0) {
        const obj = {}
        sourceRes.columns.forEach((col, i) => { obj[col] = sanitize(sourceRes.rows[0][i]) })
        source = obj
      }
    } catch (e) {
      console.warn('[Similar] source lookup failed:', e.message)
    }
  }

  const sourceTags = mergeTags(
    source ? parseTagsJson(source.tags_json) : [],
    await loadReferenceTags(client, sourceId),
  )
  const requestedTags = normalizeTags(params.tags)
  const seedTags = mergeTags(sourceTags, requestedTags)
  const seedTagKeys = new Set(seedTags.map(tagKey))

  const categoryId = params.categoryId ?? source?.category_id ?? null

  // ---- Personalisation from likes / recently viewed (signed-in only) ----
  const personalized = currentUserId && currentUserId !== 'guest'
  const affinityTags = []
  const affinityCategories = new Set()

  if (personalized) {
    try {
      const favRes = await client.execute({
        sql: `SELECT p.category_id, p.tags_json
              FROM favorites f
              JOIN products p ON p.id = f.product_id
              WHERE f.user_id = ?
              LIMIT 50`,
        args: [currentUserId],
      })
      for (const row of favRes.rows) {
        const category = sanitize(row[0])
        const tags = parseTagsJson(sanitize(row[1]))
        if (category != null && category !== '') affinityCategories.add(String(category))
        affinityTags.push(...tags)
      }
    } catch (e) {
      console.warn('[Similar] favorites affinity skipped:', e.message)
    }

    const viewedIds = resolveViewedIds(params.viewedProductIds ?? params.viewedIds)
    if (viewedIds.length > 0) {
      try {
        const placeholders = viewedIds.map(() => '?').join(',')
        const viewRes = await client.execute({
          sql: `SELECT category_id, tags_json FROM products WHERE id IN (${placeholders})`,
          args: viewedIds,
        })
        for (const row of viewRes.rows) {
          const category = sanitize(row[0])
          const tags = parseTagsJson(sanitize(row[1]))
          if (category != null && category !== '') affinityCategories.add(String(category))
          affinityTags.push(...tags)
        }
      } catch (e) {
        console.warn('[Similar] viewed affinity skipped:', e.message)
      }
    }
  }

  const sharedTagKeys = new Set(seedTagKeys)
  for (const tag of affinityTags) sharedTagKeys.add(tagKey(tag))

  // ---- Candidate products ----
  const allRes = await client.execute({
    sql: `SELECT p.*, c.name as categoryName
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id`,
    args: [],
  })
  const allProducts = mapRows(allRes)

  let candidates = allProducts.filter((p) => String(p.id) !== String(sourceId))

  // On a product page keep the pool relevant: same category or shares a source tag.
  if (sourceId != null && (categoryId != null || seedTagKeys.size > 0)) {
    candidates = candidates.filter((p) => {
      const sameCategory = categoryId != null && String(p.category_id) === String(categoryId)
      if (sameCategory) return true
      const productTags = parseTagsJson(p.tags_json)
      return productTags.some((t) => seedTagKeys.has(tagKey(t)))
    })
  }

  const useCategoryAffinity = sourceId == null && personalized && sharedTagKeys.size === 0

  const scored = candidates.map((product) => {
    const productTags = parseTagsJson(product.tags_json)
    let shared = 0
    for (const tag of productTags) {
      if (sharedTagKeys.has(tagKey(tag))) shared++
    }
    // Signed-in home feed with no tagged history yet: fall back to category affinity.
    if (useCategoryAffinity && product.category_id != null &&
        affinityCategories.has(String(product.category_id))) {
      shared++
    }
    return { product, shared }
  })

  scored.sort((a, b) => {
    if (b.shared !== a.shared) return b.shared - a.shared
    const likesDiff = (Number(b.product.likes_count) || 0) - (Number(a.product.likes_count) || 0)
    if (likesDiff !== 0) return likesDiff
    const recencyDiff = recencyValue(b.product) - recencyValue(a.product)
    if (recencyDiff !== 0) return recencyDiff
    return (Number(b.product.id) || 0) - (Number(a.product.id) || 0)
  })

  const products = scored.slice(0, limit).map((item) => item.product)

  return res.json({
    products,
    rows: products,
    meta: {
      personalized: Boolean(personalized),
      limit,
      sharedTags: [...sharedTagKeys],
    },
  })
}

// ---- Helpers ----

function resolveProductId(raw) {
  if (raw == null || raw === '') return null
  const decoded = decodeId(raw)
  if (decoded != null) return decoded
  const asNumber = Number(raw)
  return Number.isFinite(asNumber) ? asNumber : raw
}

function resolveViewedIds(raw) {
  if (!Array.isArray(raw)) return []
  const ids = []
  for (const item of raw) {
    const value = item && typeof item === 'object' ? item.id : item
    const id = resolveProductId(value)
    if (id != null && !ids.some((existing) => String(existing) === String(id))) {
      ids.push(id)
    }
    if (ids.length >= 20) break
  }
  return ids
}

function mergeTags(a, b) {
  const result = []
  const seen = new Set()
  for (const tag of [...a, ...b]) {
    const key = tagKey(tag)
    if (seen.has(key)) continue
    seen.add(key)
    result.push({ category: tag.category, value: tag.value })
  }
  return result
}

async function loadReferenceTags(client, productId) {
  if (productId == null) return []
  try {
    const result = await client.execute({
      sql: 'SELECT tag, category FROM product_tags WHERE product_id = ?',
      args: [productId],
    })
    return result.rows.map((row) => ({
      category: sanitize(row[1]),
      value: sanitize(row[0]),
    }))
  } catch {
    return []
  }
}

async function syncProductTags(client, productId, tags) {
  try {
    await client.execute({
      sql: 'DELETE FROM product_tags WHERE product_id = ?',
      args: [productId],
    })
    for (const tag of tags) {
      await client.execute({
        sql: 'INSERT OR IGNORE INTO product_tags (product_id, tag, category) VALUES (?, ?, ?)',
        args: [productId, tag.value, tag.category],
      })
    }
  } catch (e) {
    console.warn('[Products] product_tags sync skipped:', e.message)
  }
}

function recencyValue(product) {
  if (!product?.created_at) return 0
  const parsed = Date.parse(product.created_at)
  return Number.isNaN(parsed) ? 0 : parsed
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
