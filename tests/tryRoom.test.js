import { describe, it, expect, beforeEach } from 'vitest'
import {
  buildTryRoomVariants,
  extractRawVariants,
  extractGallery,
  getStockInfo,
  parsePriceValue,
  formatPriceAmount,
  buildPricePreview,
  loadTryRoomSelection,
  saveTryRoomSelection,
  clearTryRoomSelection,
  tryRoomStorageKey,
} from '../src/utils/tryRoom.js'
import { normalizeVariants } from '../src/server/actions/products.js'

function installMemoryStorage() {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  }
  return store
}

describe('Try Room variant helpers', () => {
  it('expands legacy colour variants across fallback sizes', () => {
    const product = {
      id: 1,
      name: 'Kente Dress',
      price: '$120.00',
      material: 'Kente',
      image: 'main.jpg',
      variants_json: JSON.stringify([
        { hex: '#D97706', name: 'Amber', image: 'amber.jpg', inStock: true },
        { hex: '#1E3A8A', name: 'Indigo', image: '', inStock: false },
      ]),
    }

    const variants = buildTryRoomVariants(product, ['S', 'M', 'L'])
    expect(variants).toHaveLength(6)
    expect(variants[0]).toMatchObject({
      fabric: 'Kente',
      color: 'Amber',
      size: 'S',
      image: 'amber.jpg',
      inStock: true,
      price_adjustment: 0,
    })
    expect(variants.find((v) => v.color === 'Indigo' && v.size === 'M').inStock).toBe(false)
  })

  it('accepts canonical fabric/color/size rows with stock and price adjustments', () => {
    const product = {
      id: 2,
      name: 'Suit',
      price: 'TSh 100,000',
      variants: [
        { fabric: 'Linen', color: 'Ivory', size: 'M', image: 'linen.jpg', price_adjustment: 15000, stock: 5 },
        { fabric: 'Linen', color: 'Ivory', size: 'L', image: 'linen.jpg', price_adjustment: 15000, stock: 2 },
        { fabric: 'Wool', color: 'Charcoal', size: 'M', image: 'wool.jpg', price_adjustment: -5000, stock: 0 },
      ],
    }

    const variants = buildTryRoomVariants(product)
    expect(variants).toHaveLength(3)
    expect(variants[0]).toMatchObject({ fabric: 'Linen', color: 'Ivory', size: 'M', stock: 5 })
    expect(getStockInfo(variants[0], 'In Stock').status).toBe('in-stock')
    expect(getStockInfo(variants[1], 'In Stock').status).toBe('low-stock')
    expect(getStockInfo(variants[1], 'In Stock').label).toBe('Low stock · 2 left')
    expect(getStockInfo(variants[2], 'In Stock').status).toBe('sold-out')
  })

  it('marks every variant sold out when the product is Out of Stock', () => {
    const variants = buildTryRoomVariants({
      id: 3,
      name: 'Shirt',
      status: 'Out of Stock',
      variants: [{ fabric: 'Cotton', color: 'White', size: 'S', stock: 10 }],
    })
    expect(getStockInfo(variants[0], 'Out of Stock').status).toBe('sold-out')
  })

  it('creates a synthetic signature variant when no variants exist', () => {
    const variants = buildTryRoomVariants({ id: 4, name: 'Cloth', image: 'x.jpg', price: '$10' })
    expect(variants.length).toBeGreaterThan(0)
    expect(variants[0].color).toBe('Signature')
    expect(variants.every((v) => v.fabric === 'Signature fabric')).toBe(true)
  })

  it('falls back to legacy "Colors:" lines in the description', () => {
    const raw = extractRawVariants({
      description: 'Handwoven\nColors: Gold (#D4AF37), Indigo (#1E3A8A)',
    })
    expect(raw).toHaveLength(2)
    expect(raw[0]).toMatchObject({ color: 'Gold', hex: '#D4AF37' })
  })

  it('parses, formats and adjusts prices while keeping the product currency', () => {
    expect(parsePriceValue('TSh 120,000')).toMatchObject({ amount: 120000, currency: 'TSh' })
    expect(parsePriceValue('$129.50')).toMatchObject({ amount: 129.5, currency: '$' })
    expect(formatPriceAmount(120000, 'TSh 100,000')).toBe('TSh 120,000')
    expect(formatPriceAmount(129.5, '$129.00')).toBe('$129.50')

    const preview = buildPricePreview('TSh 100,000', 15000)
    expect(preview.total).toBe(115000)
    expect(preview.formatted).toBe('TSh 115,000')
    expect(preview.adjustmentLabel).toBe('+TSh 15,000')

    const discount = buildPricePreview('$120.00', -20)
    expect(discount.total).toBe(100)
    expect(discount.formatted).toBe('$100.00')
    expect(discount.adjustmentLabel).toBe('-$20.00')
  })

  it('extracts a de-duplicated gallery from product.gallery_json or props', () => {
    expect(extractGallery({ gallery_json: JSON.stringify(['a.jpg', 'b.jpg', 'a.jpg']) }))
      .toEqual(['a.jpg', 'b.jpg'])
    expect(extractGallery({ gallery_json: JSON.stringify(['x.jpg']) }, [{ url: 'y.jpg' }]))
      .toEqual(['y.jpg'])
  })
})

describe('Try Room selection persistence', () => {
  beforeEach(() => {
    installMemoryStorage()
  })

  it('saves, loads and clears a selection per product', () => {
    saveTryRoomSelection('abc123', {
      fabric: 'Linen',
      color: 'Ivory',
      size: 'M',
      variantId: 'v-1',
    })

    expect(localStorage.getItem(tryRoomStorageKey('abc123'))).toBeTruthy()
    expect(loadTryRoomSelection('abc123')).toMatchObject({
      fabric: 'Linen',
      color: 'Ivory',
      size: 'M',
      variantId: 'v-1',
    })
    expect(loadTryRoomSelection('other-product')).toBeNull()

    clearTryRoomSelection('abc123')
    expect(loadTryRoomSelection('abc123')).toBeNull()
  })

  it('ignores corrupt storage values', () => {
    localStorage.setItem(tryRoomStorageKey(7), '{not json')
    expect(loadTryRoomSelection(7)).toBeNull()
  })
})

describe('API variant normalisation', () => {
  it('normalises canonical rows and defaults', () => {
    const out = normalizeVariants([
      {
        fabric: ' Silk ',
        color: 'Gold',
        size: 'L',
        image: 'g.jpg',
        price_adjustment: '2500',
        stock: '4.9',
      },
      { name: 'Indigo', hex: '#1E3A8A', inStock: false },
      null,
      'skip-me',
    ])

    expect(out).toHaveLength(2)
    expect(out[0]).toEqual({
      fabric: 'Silk',
      color: 'Gold',
      size: 'L',
      image: 'g.jpg',
      price_adjustment: 2500,
      stock: 4,
    })
    expect(out[1]).toMatchObject({
      fabric: '',
      color: 'Indigo',
      size: '',
      price_adjustment: 0,
      stock: null,
      hex: '#1E3A8A',
      inStock: false,
    })
  })

  it('parses JSON strings and rejects non-arrays', () => {
    expect(normalizeVariants('[{"color":"Red","stock":2}]')).toEqual([
      { fabric: '', color: 'Red', size: '', image: '', price_adjustment: 0, stock: 2 },
    ])
    expect(normalizeVariants('not-json')).toEqual([])
    expect(normalizeVariants({})).toEqual([])
  })
})
