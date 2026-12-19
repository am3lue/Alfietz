/**
 * src/utils/measurements.js
 * Body measurements helpers for the Try Room / MeasurementsForm.
 *
 * Guests are first-class here: measurements live in localStorage under
 * `alfie_app_measurements` until a server-side save_measurements action exists.
 */

export const MEASUREMENTS_STORAGE_KEY = 'alfie_app_measurements'

/**
 * Field order matches the form layout. `min`/`max` are sanity bounds in cm.
 */
export const MEASUREMENT_FIELDS = [
  { key: 'chest', label: 'Chest', hint: 'Around the fullest part of the chest', min: 50, max: 180, core: true },
  { key: 'waist', label: 'Waist', hint: 'Around the natural waistline', min: 45, max: 180, core: true },
  { key: 'hips', label: 'Hips', hint: 'Around the fullest part of the hips', min: 55, max: 190, core: true },
  { key: 'height', label: 'Height', hint: 'Standing height without shoes', min: 100, max: 230 },
  { key: 'inseam', label: 'Inseam', hint: 'Crotch to ankle', min: 40, max: 120 },
  { key: 'shoulder', label: 'Shoulder', hint: 'Shoulder point to shoulder point', min: 25, max: 80 },
  { key: 'sleeve', label: 'Sleeve', hint: 'Shoulder point to wrist', min: 30, max: 100 },
]

export const MEASUREMENT_KEYS = MEASUREMENT_FIELDS.map((f) => f.key)

/**
 * Standard size ceilings (cm). A measurement fits the first size whose
 * ceiling is >= the value. Anything above XL (or wildly mixed sizes) is Custom.
 */
const SIZE_TABLE = [
  { size: 'S', chest: 92, waist: 78, hips: 96, shoulder: 43, sleeve: 61 },
  { size: 'M', chest: 100, waist: 86, hips: 104, shoulder: 45, sleeve: 63 },
  { size: 'L', chest: 108, waist: 94, hips: 112, shoulder: 47, sleeve: 65 },
  { size: 'XL', chest: 118, waist: 106, hips: 122, shoulder: 50, sleeve: 67 },
]

const SIZE_DRIVERS = ['chest', 'waist', 'hips', 'shoulder', 'sleeve']
const FIELD_LABELS = MEASUREMENT_FIELDS.reduce((acc, f) => {
  acc[f.key] = f.label
  return acc
}, {})

export function emptyMeasurements() {
  const out = {}
  for (const key of MEASUREMENT_KEYS) out[key] = null
  return out
}

function toPositiveNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(String(value).replace(',', '.').trim())
  return Number.isFinite(n) && n > 0 ? n : null
}

export function normalizeMeasurements(raw) {
  const out = emptyMeasurements()
  if (!raw || typeof raw !== 'object') return out
  for (const key of MEASUREMENT_KEYS) {
    out[key] = toPositiveNumber(raw[key])
  }
  out.unit = 'cm'
  if (raw.updatedAt) out.updatedAt = String(raw.updatedAt)
  return out
}

function getStorage() {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

export function loadMeasurements() {
  const storage = getStorage()
  if (!storage) return emptyMeasurements()
  try {
    const raw = storage.getItem(MEASUREMENTS_STORAGE_KEY)
    if (!raw) return emptyMeasurements()
    return normalizeMeasurements(JSON.parse(raw))
  } catch {
    return emptyMeasurements()
  }
}

export function saveMeasurements(input) {
  const normalized = normalizeMeasurements(input)
  normalized.unit = 'cm'
  normalized.updatedAt = new Date().toISOString()
  const storage = getStorage()
  if (storage) {
    try {
      storage.setItem(MEASUREMENTS_STORAGE_KEY, JSON.stringify(normalized))
    } catch (e) {
      console.warn('[Measurements] Could not save to localStorage:', e)
    }
  }
  return normalized
}

export function clearMeasurements() {
  const storage = getStorage()
  if (storage) {
    try {
      storage.removeItem(MEASUREMENTS_STORAGE_KEY)
    } catch {
      /* ignore */
    }
  }
  return emptyMeasurements()
}

export function hasMeasurements(input) {
  if (!input) return false
  return MEASUREMENT_KEYS.some((key) => {
    const n = Number(input[key])
    return Number.isFinite(n) && n > 0
  })
}

/**
 * Validate raw form input. Empty fields are allowed (partial measurements can
 * still be saved), but every filled field must be a number inside its range.
 */
export function validateMeasurementInput(input = {}) {
  const values = emptyMeasurements()
  const errors = {}
  let filled = 0

  for (const field of MEASUREMENT_FIELDS) {
    const raw = input[field.key]
    if (raw === '' || raw === null || raw === undefined) continue

    const n = Number(String(raw).replace(',', '.').trim())
    if (!Number.isFinite(n)) {
      errors[field.key] = `${field.label} must be a number`
      continue
    }
    if (n < field.min || n > field.max) {
      errors[field.key] = `${field.label} should be between ${field.min} and ${field.max} cm`
      continue
    }
    values[field.key] = n
    filled++
  }

  if (filled === 0 && Object.keys(errors).length === 0) {
    errors._form = 'Enter at least one measurement before saving.'
  }

  return { values, errors, filled }
}

function customResult(reason) {
  return { size: 'Custom', label: 'Custom', reason, needsCustom: true }
}

/**
 * Suggest S / M / L / XL or Custom from body measurements (cm).
 *
 * - Chest and waist are required for an alpha-size suggestion; hips, shoulder
 *   and sleeve refine it when provided.
 * - Sizes are driven by the largest required size across provided drivers, so
 *   the garment is never too tight. A two-size gap between drivers (or a very
 *   short/tall frame) means ready-to-wear won't fit -> Custom.
 *
 * @returns {{ size: 'S'|'M'|'L'|'XL'|'Custom'|null, label: string, reason: string, needsCustom: boolean }}
 */
export function recommendSize(input = {}) {
  const m = normalizeMeasurements(input)
  const hasChest = Number.isFinite(m.chest) && m.chest > 0
  const hasWaist = Number.isFinite(m.waist) && m.waist > 0

  if (!hasChest || !hasWaist) {
    return {
      size: null,
      label: '',
      reason: 'Add your chest and waist (in cm) to get a size recommendation.',
      needsCustom: false,
    }
  }

  const drivers = []
  for (const key of SIZE_DRIVERS) {
    const value = m[key]
    if (!Number.isFinite(value) || value <= 0) continue
    const index = SIZE_TABLE.findIndex((row) => value <= row[key])
    if (index === -1) {
      const max = SIZE_TABLE[SIZE_TABLE.length - 1][key]
      return customResult(
        `Your ${FIELD_LABELS[key].toLowerCase()} (${value} cm) is above the standard XL range (${max} cm), so a made-to-measure fit is best.`
      )
    }
    drivers.push({ key, value, index })
  }

  const maxIndex = Math.max(...drivers.map((d) => d.index))
  const minIndex = Math.min(...drivers.map((d) => d.index))

  if (maxIndex - minIndex >= 2) {
    const detail = drivers
      .map((d) => `${FIELD_LABELS[d.key].toLowerCase()} ${d.value} cm`)
      .join(', ')
    return customResult(
      `Your measurements span more than one standard size (${detail}). A custom fit will flatter you best.`
    )
  }

  if (Number.isFinite(m.height) && m.height > 0 && (m.height < 145 || m.height > 200)) {
    return customResult(
      `At ${m.height} cm, standard lengths may not work — we recommend a custom fit for the right proportions.`
    )
  }

  if (Number.isFinite(m.inseam) && m.inseam > 0 && (m.inseam < 60 || m.inseam > 95)) {
    return customResult(
      `Your inseam (${m.inseam} cm) is outside standard ready-to-wear lengths, so a custom hem is best.`
    )
  }

  const size = SIZE_TABLE[maxIndex].size
  const reason = maxIndex > minIndex
    ? `Sized up to ${size} for a comfortable fit across your measurements.`
    : `Your measurements fit the standard ${size} range.`

  return { size, label: size, reason, needsCustom: false }
}

/**
 * Short human summary for the product page (e.g. "Chest 98 · Waist 82 · Hips 100 cm").
 */
export function formatMeasurementSummary(input) {
  if (!input) return ''
  const parts = []
  for (const key of ['chest', 'waist', 'hips']) {
    const value = toPositiveNumber(input[key])
    if (value) parts.push(`${FIELD_LABELS[key]} ${value} cm`)
  }
  return parts.join(' · ')
}
