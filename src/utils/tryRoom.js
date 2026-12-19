/**
 * src/utils/tryRoom.js
 * Pure helpers for the Try Room: variant normalisation, stock status, live
 * pricing, gallery extraction, and per-product selection persistence.
 *
 * Canonical variant shape (stored in products.variants_json):
 *   { fabric, color, size, image, price_adjustment, stock }
 *
 * Legacy colour-only rows ({ hex, name, image, inStock }) are still accepted
 * and expanded across the fallback size list so old products keep working.
 */

export const TRY_ROOM_STORAGE_PREFIX = 'alfie_app_try_room_'
export const LOW_STOCK_THRESHOLD = 3
export const DEFAULT_FALLBACK_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Custom Size']
export const DEFAULT_FABRIC = 'Signature fabric'
export const DEFAULT_COLOR = 'Signature'

function asText(value) {
  return value === null || value === undefined ? '' : String(value).trim()
}

function asNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function asStock(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.max(0, Math.floor(n))
}

function asBool(value, fallback = true) {
  if (value === undefined || value === null) return fallback
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase()
    if (['false', '0', 'no', 'out'].includes(v)) return false
    if (['true', '1', 'yes', 'in'].includes(v)) return true
  }
  return Boolean(value)
}

function parseJson(value) {
  if (Array.isArray(value) || (value && typeof value === 'object')) return value
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function slug(value) {
  return asText(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 's'
}

/**
 * Find the raw variant list from any of the shapes products arrive in.
 */
export function extractRawVariants(product) {
  if (!product || typeof product !== 'object') return []

  if (Array.isArray(product.variants) && product.variants.length) return product.variants

  const fromJson = parseJson(product.variants_json)
  if (Array.isArray(fromJson) && fromJson.length) return fromJson

  if (Array.isArray(product.colors) && product.colors.length) return product.colors

  // Legacy description marker: "Colors: Gold (#D4AF37), Indigo (#1E3A8A)"
  const description = typeof product.description === 'string' ? product.description : ''
  const colorLine = description.match(/Colors:\s*(.*)/i)
  if (colorLine && colorLine[1]) {
    const parts = colorLine[1].split(',').map((s) => s.trim()).filter(Boolean)
    if (parts.length) {
      return parts.map((part) => {
        const m = part.match(/(.*?)\s*\(([^)]+)\)/)
        return m
          ? { color: m[1].trim(), hex: m[2].trim() }
          : { color: part, hex: '' }
      })
    }
  }

  return []
}

export function normalizeVariant(raw, index = 0) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const stock = asStock(src.stock ?? src.quantity ?? src.inventory)
  const inStockRaw = src.inStock !== undefined ? src.inStock : src.in_stock
  const inStock = stock !== null ? stock > 0 : asBool(inStockRaw, true)

  return {
    id: src.id !== undefined && src.id !== null && src.id !== '' ? String(src.id) : `v-${index}`,
    fabric: asText(src.fabric ?? src.fabricName ?? src.material),
    color: asText(src.color ?? src.colour ?? src.name),
    hex: asText(src.hex ?? src.color_hex ?? src.swatch ?? src.colorCode),
    size: asText(src.size ?? src.size_label),
    image: asText(src.image ?? src.image_url ?? src.img),
    price_adjustment: asNumber(src.price_adjustment ?? src.priceAdjustment ?? src.priceAdjust, 0),
    stock,
    inStock,
  }
}

/**
 * Build a complete fabric × color × size variant matrix for the Try Room.
 * - Colour-only legacy variants are expanded across `fallbackSizes`.
 * - Products with no variants get a synthetic signature variant.
 */
export function buildTryRoomVariants(product, fallbackSizes = DEFAULT_FALLBACK_SIZES) {
  if (!product) return []

  const sizes = Array.isArray(fallbackSizes) && fallbackSizes.length
    ? fallbackSizes
    : DEFAULT_FALLBACK_SIZES
  const defaultFabric = asText(product.material) || DEFAULT_FABRIC

  const rawList = extractRawVariants(product)
  let base = rawList.map((raw, index) => normalizeVariant(raw, index))

  if (base.length === 0) {
    base = [normalizeVariant({
      fabric: defaultFabric,
      color: DEFAULT_COLOR,
      image: product.image || '',
      price_adjustment: 0,
      stock: product.status === 'Out of Stock' ? 0 : null,
      inStock: product.status !== 'Out of Stock',
    }, 0)]
  }

  const out = []
  base.forEach((variant) => {
    const fabric = variant.fabric || defaultFabric
    const color = variant.color || DEFAULT_COLOR
    const variantSizes = variant.size ? [variant.size] : sizes

    variantSizes.forEach((size) => {
      out.push({
        ...variant,
        id: variant.size ? variant.id : `${variant.id}-${slug(size)}`,
        fabric,
        color,
        size,
        inStock: variant.stock !== null ? variant.stock > 0 : variant.inStock,
      })
    })
  })

  return out
}

/**
 * Stock status for a variant: 'in-stock' | 'low-stock' | 'sold-out'.
 * A product marked Out of Stock makes every variant sold out.
 */
export function getStockInfo(variant, productStatus = 'In Stock', lowStockThreshold = LOW_STOCK_THRESHOLD) {
  const productOut = String(productStatus || '').trim().toLowerCase() === 'out of stock'
  if (productOut || !variant) {
    return { status: 'sold-out', label: 'Sold out', shortLabel: 'Sold out', inStock: false, stock: 0 }
  }

  if (variant.stock !== null && variant.stock !== undefined) {
    if (variant.stock <= 0) {
      return { status: 'sold-out', label: 'Sold out', shortLabel: 'Sold out', inStock: false, stock: 0 }
    }
    if (variant.stock <= lowStockThreshold) {
      return {
        status: 'low-stock',
        label: `Low stock · ${variant.stock} left`,
        shortLabel: 'Low stock',
        inStock: true,
        stock: variant.stock,
      }
    }
    return { status: 'in-stock', label: 'In stock', shortLabel: 'In stock', inStock: true, stock: variant.stock }
  }

  if (!variant.inStock) {
    return { status: 'sold-out', label: 'Sold out', shortLabel: 'Sold out', inStock: false, stock: null }
  }
  return { status: 'in-stock', label: 'In stock', shortLabel: 'In stock', inStock: true, stock: null }
}

/**
 * Parse price strings like "TSh 120,000", "$129.00" or plain numbers.
 */
export function parsePriceValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { amount: value, currency: '', hasDecimals: !Number.isInteger(value), raw: String(value) }
  }
  const raw = asText(value)
  if (!raw) return { amount: 0, currency: '', hasDecimals: false, raw: '' }

  const match = raw.match(/\d[\d,]*(?:\.\d+)?/)
  if (!match) return { amount: 0, currency: raw, hasDecimals: false, raw }

  const amount = Number(match[0].replace(/,/g, ''))
  const prefix = raw.slice(0, match.index).trim()
  const known = prefix.match(/(TSh|USh|KSh|\$|€|£|¥)/i)
  const currency = known
    ? known[1]
    : prefix.replace(/[^A-Za-z$€£¥]/g, '').slice(0, 6)

  return {
    amount: Number.isFinite(amount) ? amount : 0,
    currency,
    hasDecimals: /\.\d/.test(match[0]),
    raw,
  }
}

export function formatPriceAmount(amount, template) {
  const tpl = parsePriceValue(template)
  const currency = tpl.currency || ''
  const isSymbol = ['$', '€', '£', '¥'].includes(currency)
  const showDecimals = tpl.hasDecimals || !Number.isInteger(amount)
  const formatted = Math.max(0, amount).toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })
  if (!currency) return formatted
  return isSymbol ? `${currency}${formatted}` : `${currency} ${formatted}`
}

/**
 * Live preview totals: base product price + variant price_adjustment.
 */
export function buildPricePreview(basePrice, priceAdjustment = 0) {
  const parsed = parsePriceValue(basePrice)
  const adjustment = asNumber(priceAdjustment, 0)
  const total = Math.max(0, parsed.amount + adjustment)
  const formatted = formatPriceAmount(total, basePrice)
  const formattedBase = formatPriceAmount(parsed.amount, basePrice)

  let adjustmentLabel = ''
  if (adjustment !== 0) {
    const absLabel = formatPriceAmount(Math.abs(adjustment), basePrice)
    adjustmentLabel = `${adjustment > 0 ? '+' : '-'}${absLabel}`
  }

  return {
    baseAmount: parsed.amount,
    adjustment,
    total,
    formatted,
    formattedBase,
    adjustmentLabel,
    currency: parsed.currency,
  }
}

/**
 * Normalised gallery image URLs from a prop or product.gallery_json.
 */
export function extractGallery(product, providedGallery) {
  let source = Array.isArray(providedGallery) ? providedGallery : []
  if (!source.length && product) {
    const fromJson = parseJson(product.gallery_json)
    if (Array.isArray(fromJson)) source = fromJson
    else if (Array.isArray(product.gallery)) source = product.gallery
  }
  if (!Array.isArray(source)) return []

  const seen = new Set()
  const out = []
  for (const item of source) {
    const url = typeof item === 'string' ? item : (item?.url || item?.image || '')
    if (typeof url === 'string' && url && !seen.has(url)) {
      seen.add(url)
      out.push(url)
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Per-product Try Room selection persistence (localStorage)
// ---------------------------------------------------------------------------

export function tryRoomStorageKey(productId) {
  return `${TRY_ROOM_STORAGE_PREFIX}${productId}`
}

export function loadTryRoomSelection(productId) {
  if (productId === undefined || productId === null) return null
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(tryRoomStorageKey(productId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      fabric: asText(parsed.fabric),
      color: asText(parsed.color),
      size: asText(parsed.size),
      variantId: parsed.variantId !== undefined && parsed.variantId !== null ? String(parsed.variantId) : '',
      updatedAt: parsed.updatedAt || null,
    }
  } catch {
    return null
  }
}

export function saveTryRoomSelection(productId, selection) {
  if (productId === undefined || productId === null || !selection) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(tryRoomStorageKey(productId), JSON.stringify({
      fabric: asText(selection.fabric),
      color: asText(selection.color),
      size: asText(selection.size),
      variantId: selection.variantId !== undefined && selection.variantId !== null ? String(selection.variantId) : '',
      updatedAt: new Date().toISOString(),
    }))
  } catch (e) {
    console.warn('[TryRoom] Could not persist selection:', e)
  }
}

export function clearTryRoomSelection(productId) {
  if (productId === undefined || productId === null) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(tryRoomStorageKey(productId))
  } catch {
    /* ignore */
  }
}
