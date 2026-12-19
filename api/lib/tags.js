/**
 * api/lib/tags.js
 * Shared helpers for product tags (style / material / occasion / color).
 *
 * Tags are normalised to lowercase values and stored in two places:
 *  - products.tags_json: JSON array of canonical strings, e.g. ["style:ankara"]
 *  - product_tags: normalised reference rows for filtering / tag management
 */

export const TAG_CATEGORIES = ['style', 'material', 'occasion', 'color']

export const DEFAULT_TAG_OPTIONS = {
  style: [
    'ankara', 'kente', 'kitenge', 'shweshwe', 'dashiki', 'boubou',
    'agbada', 'bespoke', 'minimalist', 'traditional', 'modern', 'streetwear',
  ],
  material: [
    'cotton', 'silk', 'linen', 'leather', 'wax print', 'wool',
    'denim', 'beads', 'raffia', 'kente cloth', 'lace',
  ],
  occasion: [
    'wedding', 'everyday', 'formal', 'festival', 'ceremony',
    'party', 'office', 'travel', 'graduation', 'funeral',
  ],
  color: [
    'black', 'white', 'gold', 'indigo', 'red', 'green',
    'blue', 'earth tones', 'multicolor', 'cream', 'purple', 'orange',
  ],
}

const MAX_TAGS = 20
const MAX_VALUE_LENGTH = 32

const CATEGORY_ALIASES = {
  style: 'style',
  styles: 'style',
  material: 'material',
  materials: 'material',
  occasion: 'occasion',
  occasions: 'occasion',
  color: 'color',
  colors: 'color',
  colour: 'color',
  colours: 'color',
}

export function normalizeCategory(category) {
  const key = String(category || 'style').trim().toLowerCase()
  return CATEGORY_ALIASES[key] || 'style'
}

export function normalizeTagValue(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_VALUE_LENGTH)
}

export function canonicalTag(category, value) {
  return `${normalizeCategory(category)}:${normalizeTagValue(value)}`
}

export function tagKey(tag) {
  return canonicalTag(tag.category, tag.value)
}

function addTag(result, seen, category, rawValue) {
  const value = normalizeTagValue(rawValue)
  if (!value) return
  const cat = normalizeCategory(category)
  const key = `${cat}:${value}`
  if (seen.has(key)) return
  seen.add(key)
  result.push({ category: cat, value })
}

function parseTagString(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return null
  const idx = text.indexOf(':')
  if (idx > 0) {
    const prefix = text.slice(0, idx).trim().toLowerCase()
    if (CATEGORY_ALIASES[prefix]) {
      return { category: CATEGORY_ALIASES[prefix], value: text.slice(idx + 1) }
    }
  }
  return { category: 'style', value: text }
}

/**
 * Accepts an array of strings, canonical "category:value" strings,
 * objects ({ category|type, value|tag|name }), or a JSON string.
 * Returns [{ category, value }] deduped and capped.
 */
export function normalizeTags(input) {
  if (input == null || input === '') return []

  let source = input
  if (typeof source === 'string') {
    const trimmed = source.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[')) {
      try {
        source = JSON.parse(trimmed)
      } catch {
        source = trimmed.split(',')
      }
    } else if (trimmed.includes(',')) {
      source = trimmed.split(',')
    } else {
      source = [trimmed]
    }
  }

  if (!Array.isArray(source)) {
    source = [source]
  }

  const result = []
  const seen = new Set()

  for (const item of source) {
    if (item == null) continue
    if (typeof item === 'string') {
      const parsed = parseTagString(item)
      if (parsed) addTag(result, seen, parsed.category, parsed.value)
    } else if (typeof item === 'object') {
      const category = item.category ?? item.type ?? item.kind ?? item.group ?? 'style'
      const value = item.value ?? item.tag ?? item.name ?? item.label
      if (value != null) addTag(result, seen, category, value)
    }
    if (result.length >= MAX_TAGS) break
  }

  return result
}

/** Parse the JSON stored in products.tags_json. */
export function parseTagsJson(raw) {
  if (!raw) return []
  if (typeof raw === 'string') {
    try {
      return normalizeTags(JSON.parse(raw))
    } catch {
      return normalizeTags(raw)
    }
  }
  return normalizeTags(raw)
}

/** Serialize normalised tags into the canonical string stored in tags_json. */
export function serializeTags(tags) {
  return JSON.stringify(normalizeTags(tags).map((t) => `${t.category}:${t.value}`))
}
