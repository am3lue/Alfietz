<script setup>
/**
 * MeasurementsForm.vue — client body measurements with instant size guidance.
 *
 * Persists to localStorage (`alfie_app_measurements`) so guest users keep
 * their fit profile across refreshes. Emits `saved` with the normalised
 * measurements and recommendation so a parent (e.g. TryRoom host) can update
 * its badge immediately.
 */
import { reactive, ref, computed, onMounted, onBeforeUnmount } from 'vue'
import {
  MEASUREMENT_FIELDS,
  MEASUREMENT_KEYS,
  loadMeasurements,
  normalizeMeasurements,
  saveMeasurements,
  clearMeasurements,
  validateMeasurementInput,
  recommendSize,
} from '../../utils/measurements'

const props = defineProps({
  initialMeasurements: {
    type: Object,
    default: null,
  },
  showCancel: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['saved', 'cleared', 'cancel'])

const SAMPLE_PLACEHOLDERS = {
  chest: '98',
  waist: '82',
  hips: '100',
  height: '172',
  inseam: '78',
  shoulder: '44',
  sleeve: '62',
}

const form = reactive({})
for (const key of MEASUREMENT_KEYS) form[key] = ''

const errors = reactive({})
const statusMessage = ref('')
const statusType = ref('success')
const confirmingClear = ref(false)

let statusTimer = null
let clearTimer = null

const savedSnapshot = ref('')

function snapshotOf(values) {
  return JSON.stringify(MEASUREMENT_KEYS.map((key) => values?.[key] ?? null))
}

function fillForm(source) {
  const values = normalizeMeasurements(source)
  for (const key of MEASUREMENT_KEYS) {
    form[key] = values[key] !== null && values[key] !== undefined ? String(values[key]) : ''
  }
  savedSnapshot.value = snapshotOf(values)
}

onMounted(() => {
  const source = props.initialMeasurements && Object.keys(props.initialMeasurements).length
    ? props.initialMeasurements
    : loadMeasurements()
  fillForm(source)
})

onBeforeUnmount(() => {
  if (statusTimer) clearTimeout(statusTimer)
  if (clearTimer) clearTimeout(clearTimer)
})

const formInput = computed(() => {
  const raw = {}
  for (const key of MEASUREMENT_KEYS) raw[key] = form[key]
  return raw
})

const liveRecommendation = computed(() => recommendSize(formInput.value))

const isDirty = computed(() => {
  const raw = {}
  for (const key of MEASUREMENT_KEYS) raw[key] = form[key]
  return snapshotOf(normalizeMeasurements(raw)) !== savedSnapshot.value
})

function clearFieldErrors() {
  for (const key of Object.keys(errors)) delete errors[key]
}

function onFieldInput(key) {
  if (errors[key]) delete errors[key]
  if (errors._form) delete errors._form
  if (statusMessage.value) {
    statusMessage.value = ''
    if (statusTimer) clearTimeout(statusTimer)
  }
}

function flashStatus(message, type = 'success') {
  statusMessage.value = message
  statusType.value = type
  if (statusTimer) clearTimeout(statusTimer)
  statusTimer = setTimeout(() => {
    statusMessage.value = ''
  }, 4500)
}

function handleSave() {
  clearFieldErrors()
  const { values, errors: validationErrors } = validateMeasurementInput(formInput.value)

  if (Object.keys(validationErrors).length > 0) {
    Object.assign(errors, validationErrors)
    flashStatus('Please fix the highlighted fields.', 'error')
    return
  }

  const saved = saveMeasurements(values)
  const recommendation = recommendSize(saved)
  savedSnapshot.value = snapshotOf(saved)
  flashStatus(
    recommendation.size
      ? `Saved on this device — recommended size: ${recommendation.size}`
      : 'Saved on this device. Add chest & waist for a size recommendation.',
    'success'
  )
  emit('saved', { measurements: saved, recommendation })
}

function handleClear() {
  if (!confirmingClear.value) {
    confirmingClear.value = true
    flashStatus('Tap "Clear saved data" again to erase your measurements.', 'info')
    if (clearTimer) clearTimeout(clearTimer)
    clearTimer = setTimeout(() => {
      confirmingClear.value = false
    }, 3500)
    return
  }

  if (clearTimer) clearTimeout(clearTimer)
  confirmingClear.value = false
  clearFieldErrors()
  const cleared = clearMeasurements()
  fillForm(cleared)
  flashStatus('Measurements cleared from this device.', 'info')
  emit('cleared', cleared)
}

function placeholderFor(field) {
  return `e.g. ${SAMPLE_PLACEHOLDERS[field.key] || ''}`
}
</script>

<template>
  <form class="measurements-form" novalidate @submit.prevent="handleSave">
    <p class="form-intro">
      Enter your body measurements in centimetres. Everything is saved privately
      on this device — no account required.
    </p>

    <div class="fields-grid">
      <div
        v-for="field in MEASUREMENT_FIELDS"
        :key="field.key"
        class="field"
        :class="{ 'has-error': errors[field.key], 'is-core': field.core }"
      >
        <label :for="`measurement-${field.key}`" class="field-label">
          {{ field.label }}
          <span class="unit">cm</span>
          <span v-if="field.core" class="core-tag">core</span>
        </label>
        <input
          :id="`measurement-${field.key}`"
          v-model="form[field.key]"
          type="number"
          inputmode="decimal"
          step="0.5"
          min="0"
          :placeholder="placeholderFor(field)"
          :aria-invalid="errors[field.key] ? 'true' : undefined"
          :aria-describedby="errors[field.key] ? `measurement-${field.key}-error` : `measurement-${field.key}-hint`"
          class="field-input"
          @input="onFieldInput(field.key)"
        />
        <span
          v-if="errors[field.key]"
          :id="`measurement-${field.key}-error`"
          class="field-error"
          role="alert"
        >
          {{ errors[field.key] }}
        </span>
        <span v-else :id="`measurement-${field.key}-hint`" class="field-hint">{{ field.hint }}</span>
      </div>
    </div>

    <p v-if="errors._form" class="form-error" role="alert">{{ errors._form }}</p>

    <!-- LIVE SIZE RECOMMENDATION -->
    <div class="recommendation-panel" aria-live="polite">
      <template v-if="liveRecommendation.size">
        <div class="recommendation-head">
          <span class="recommendation-eyebrow">Size recommendation</span>
          <span
            class="recommendation-badge"
            :class="{ custom: liveRecommendation.needsCustom }"
          >
            Recommended size: {{ liveRecommendation.size }}
          </span>
        </div>
        <p class="recommendation-reason">{{ liveRecommendation.reason }}</p>
      </template>
      <template v-else>
        <div class="recommendation-head">
          <span class="recommendation-eyebrow">Size recommendation</span>
        </div>
        <p class="recommendation-reason">{{ liveRecommendation.reason }}</p>
      </template>
    </div>

    <div class="form-actions">
      <button type="submit" class="save-btn">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
        {{ isDirty ? 'Save measurements' : 'Save measurements' }}
      </button>
      <button
        type="button"
        class="clear-btn"
        :class="{ confirming: confirmingClear }"
        @click="handleClear"
      >
        {{ confirmingClear ? 'Tap again to clear' : 'Clear saved data' }}
      </button>
      <button
        v-if="showCancel"
        type="button"
        class="cancel-btn"
        @click="$emit('cancel')"
      >
        Cancel
      </button>
    </div>

    <p
      v-if="statusMessage"
      class="status-line"
      :class="statusType"
      role="status"
    >
      {{ statusMessage }}
    </p>
  </form>
</template>

<style scoped>
.measurements-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--text-primary);
}

.form-intro {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-muted);
}

.fields-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
}

@media (max-width: 380px) {
  .fields-grid { grid-template-columns: 1fr; }
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.field-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.unit {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 700;
  color: var(--text-amber);
  opacity: 0.85;
  text-transform: none;
  letter-spacing: 0;
}

.core-tag {
  margin-left: auto;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.1em;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(217, 119, 6, 0.14);
  border: 1px solid rgba(217, 119, 6, 0.35);
  color: var(--text-amber);
}

.field-input {
  width: 100%;
  min-height: 48px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--input-bg);
  border: 2px solid var(--input-border);
  color: var(--input-text);
  font-size: 16px; /* prevents iOS zoom on focus */
  font-weight: 700;
  font-family: 'JetBrains Mono', monospace;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
  -moz-appearance: textfield;
}

.field-input::-webkit-outer-spin-button,
.field-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.field-input::placeholder {
  color: var(--input-placeholder);
  font-weight: 500;
}

.field-input:focus {
  border-color: var(--accent-amber);
  box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.18);
}

.field.has-error .field-input {
  border-color: #EF4444;
}

.field-error {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.35;
  color: #FCA5A5;
}

.field-hint {
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--text-muted);
  opacity: 0.82;
}

.form-error {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(127, 29, 29, 0.35);
  border: 1px solid rgba(248, 113, 113, 0.4);
  color: #FCA5A5;
  font-size: 12px;
  font-weight: 600;
}

.recommendation-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(217, 119, 6, 0.08);
  border: 1px solid rgba(217, 119, 6, 0.28);
}

.recommendation-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.recommendation-eyebrow {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.recommendation-badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(22, 101, 52, 0.35);
  border: 1px solid rgba(74, 222, 128, 0.45);
  color: #BBF7D0;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.01em;
}

.recommendation-badge.custom {
  background: rgba(180, 83, 9, 0.3);
  border-color: rgba(251, 191, 36, 0.5);
  color: #FDE68A;
}

.recommendation-reason {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.save-btn,
.clear-btn,
.cancel-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 12px 18px;
  border-radius: 14px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.15s ease, background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.save-btn {
  flex: 1 1 190px;
  background: linear-gradient(135deg, #D97706 0%, #B45309 100%);
  border: 1px solid rgba(251, 191, 36, 0.35);
  color: #fff;
  box-shadow: 0 0 18px rgba(217, 119, 6, 0.3);
}

.save-btn:hover { filter: brightness(1.07); }
.save-btn:active { transform: scale(0.985); }

.clear-btn {
  background: transparent;
  border: 1px solid var(--glass-border);
  color: var(--text-muted);
}

.clear-btn:hover {
  border-color: rgba(248, 113, 113, 0.55);
  color: #FCA5A5;
}

.clear-btn.confirming {
  border-color: #EF4444;
  background: rgba(127, 29, 29, 0.3);
  color: #FEE2E2;
}

.cancel-btn {
  background: var(--wood-deep);
  border: 1px solid var(--glass-border);
  color: var(--text-primary);
}

.save-btn:focus-visible,
.clear-btn:focus-visible,
.cancel-btn:focus-visible,
.field-input:focus-visible {
  outline: 2px solid var(--text-amber);
  outline-offset: 2px;
}

.status-line {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
}

.status-line.success { color: #86EFAC; }
.status-line.error { color: #FCA5A5; }
.status-line.info { color: var(--text-amber); }

@media (prefers-reduced-motion: reduce) {
  .field-input,
  .save-btn,
  .clear-btn,
  .cancel-btn {
    transition: none !important;
  }
}
</style>
