/**
 * api/actions/tags.js
 * Product tag actions: get_product_tags.
 */

import { sanitize } from '../lib/auth.js'
import {
  TAG_CATEGORIES,
  DEFAULT_TAG_OPTIONS,
  normalizeCategory,
  normalizeTagValue,
  parseTagsJson,
} from '../lib/tags.js'

/**
 * Return every available product tag grouped by category.
 * Combines the curated default options with tags used by products.
 */
export async function handleGetProductTags(client, res) {
  const groupedCounts = {}

  for (const category of TAG_CATEGORIES) {
    groupedCounts[category] = new Map()
    for (const value of DEFAULT_TAG_OPTIONS[category]) {
      groupedCounts[category].set(value, 0)
    }
  }

  // Tags stored in the normalised reference table (includes usage counts)
  try {
    const result = await client.execute({
      sql: 'SELECT tag, category, COUNT(*) as count FROM product_tags GROUP BY tag, category',
      args: [],
    })
    for (const row of result.rows) {
      const obj = {}
      result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
      const category = normalizeCategory(obj.category)
      const value = normalizeTagValue(obj.tag)
      if (!value) continue
      const count = parseInt(obj.count, 10) || 0
      const map = groupedCounts[category]
      map.set(value, (map.get(value) || 0) + count)
    }
  } catch (e) {
    console.warn('[Tags] product_tags lookup skipped:', e.message)
  }

  // Fallback for products whose tags_json was saved before the reference table existed
  try {
    const result = await client.execute({
      sql: "SELECT tags_json FROM products WHERE tags_json IS NOT NULL AND tags_json != ''",
      args: [],
    })
    for (const row of result.rows) {
      const tags = parseTagsJson(row[0])
      for (const tag of tags) {
        const map = groupedCounts[tag.category]
        if (!map.has(tag.value)) map.set(tag.value, 0)
      }
    }
  } catch (e) {
    console.warn('[Tags] tags_json lookup skipped:', e.message)
  }

  const grouped = {}
  const tags = []

  for (const category of TAG_CATEGORIES) {
    const list = [...groupedCounts[category].entries()]
      .map(([value, count]) => ({
        category,
        value,
        tag: `${category}:${value}`,
        count,
      }))
      .sort((a, b) => (b.count - a.count) || a.value.localeCompare(b.value))

    grouped[category] = list
    tags.push(...list)
  }

  return res.json({ categories: TAG_CATEGORIES, tags, grouped })
}
