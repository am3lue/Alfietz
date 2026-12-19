import { describe, it, expect, beforeEach } from 'vitest'
import {
  MEASUREMENTS_STORAGE_KEY,
  MEASUREMENT_KEYS,
  emptyMeasurements,
  normalizeMeasurements,
  loadMeasurements,
  saveMeasurements,
  clearMeasurements,
  hasMeasurements,
  validateMeasurementInput,
  recommendSize,
  formatMeasurementSummary,
} from '../src/utils/measurements.js'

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

describe('measurement storage', () => {
  beforeEach(() => {
    installMemoryStorage()
  })

  it('normalises numbers and ignores invalid values', () => {
    const out = normalizeMeasurements({
      chest: '98',
      waist: '82,5',
      hips: 'abc',
      height: '',
      sleeve: -10,
    })
    expect(out.chest).toBe(98)
    expect(out.waist).toBe(82.5)
    expect(out.hips).toBeNull()
    expect(out.height).toBeNull()
    expect(out.sleeve).toBeNull()
    expect(out.unit).toBe('cm')
  })

  it('saves, loads and clears measurements in localStorage', () => {
    const saved = saveMeasurements({ chest: 98, waist: 82, hips: 100, height: 172 })
    expect(saved.updatedAt).toBeTruthy()

    const raw = JSON.parse(localStorage.getItem(MEASUREMENTS_STORAGE_KEY))
    expect(raw.chest).toBe(98)

    const loaded = loadMeasurements()
    expect(loaded).toMatchObject({ chest: 98, waist: 82, hips: 100, height: 172 })
    expect(hasMeasurements(loaded)).toBe(true)

    clearMeasurements()
    expect(loadMeasurements()).toEqual(emptyMeasurements())
  })

  it('returns empty measurements for corrupt storage', () => {
    localStorage.setItem(MEASUREMENTS_STORAGE_KEY, 'not-json')
    expect(loadMeasurements()).toEqual(emptyMeasurements())
  })
})

describe('measurement validation', () => {
  it('requires at least one value', () => {
    const { errors } = validateMeasurementInput({})
    expect(errors._form).toMatch(/at least one/i)
  })

  it('rejects out-of-range and non-numeric values', () => {
    const { errors, filled } = validateMeasurementInput({
      chest: 10,
      waist: 'wide',
      hips: 100,
    })
    expect(filled).toBe(1)
    expect(errors.chest).toMatch(/between 50 and 180/)
    expect(errors.waist).toMatch(/must be a number/)
  })

  it('accepts partial valid input', () => {
    const { values, errors, filled } = validateMeasurementInput({ chest: 100, waist: 84 })
    expect(errors).toEqual({})
    expect(filled).toBe(2)
    expect(values).toMatchObject({ chest: 100, waist: 84 })
  })
})

describe('recommendSize', () => {
  it('returns null without chest and waist', () => {
    const result = recommendSize({ chest: 98 })
    expect(result.size).toBeNull()
    expect(result.reason).toMatch(/chest and waist/i)
  })

  it('recommends standard alpha sizes from chest/waist', () => {
    expect(recommendSize({ chest: 90, waist: 74 }).size).toBe('S')
    expect(recommendSize({ chest: 98, waist: 82 }).size).toBe('M')
    expect(recommendSize({ chest: 106, waist: 92 }).size).toBe('L')
    expect(recommendSize({ chest: 116, waist: 102 }).size).toBe('XL')
  })

  it('sizes up when drivers disagree within one size', () => {
    const result = recommendSize({ chest: 92, waist: 86 })
    expect(result.size).toBe('M')
    expect(result.reason).toMatch(/sized up/i)
  })

  it('recommends Custom for measurements beyond XL', () => {
    const result = recommendSize({ chest: 130, waist: 110 })
    expect(result.size).toBe('Custom')
    expect(result.needsCustom).toBe(true)
  })

  it('recommends Custom when measurements span multiple sizes', () => {
    const result = recommendSize({ chest: 90, waist: 100 })
    expect(result.size).toBe('Custom')
    expect(result.needsCustom).toBe(true)
  })

  it('recommends Custom for heights or inseams outside standard ranges', () => {
    expect(recommendSize({ chest: 98, waist: 82, height: 135 }).size).toBe('Custom')
    expect(recommendSize({ chest: 98, waist: 82, inseam: 105 }).size).toBe('Custom')
  })

  it('formats a short summary', () => {
    expect(formatMeasurementSummary({ chest: 98, waist: 82, hips: 100, height: 172 }))
      .toBe('Chest 98 cm · Waist 82 cm · Hips 100 cm')
    expect(formatMeasurementSummary({})).toBe('')
  })
})
