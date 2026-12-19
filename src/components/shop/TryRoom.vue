<script setup>
/**
 * TryRoom.vue — Stage 1 client try-out for a product.
 *
 * Self-contained live preview: fabric, colour and size selection swap the
 * main image and update the live price immediately (no page reload).
 * Selection is persisted per product in localStorage so guests keep their
 * choices after a refresh.
 */
import { ref, computed, watch, onMounted } from 'vue'
import {
  buildTryRoomVariants,
  extractGallery,
  getStockInfo,
  buildPricePreview,
  loadTryRoomSelection,
  saveTryRoomSelection,
} from '../../utils/tryRoom'

const props = defineProps({
  product: {
    type: Object,
    required: true,
  },
  recommendedSize: {
    type: String,
    default: '',
  },
  gallery: {
    type: Array,
    default: () => [],
  },
  fallbackSizes: {
    type: Array,
    default: () => ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Custom Size'],
  },
  lowStockThreshold: {
    type: Number,
    default: 3,
  },
})

const emit = defineEmits(['update:selection', 'add-to-cart', 'book', 'open-measurements'])

const productId = computed(() => props.product?.id ?? null)
const productStatus = computed(() => props.product?.status || 'In Stock')
const fallbackSizes = computed(() =>
  Array.isArray(props.fallbackSizes) && props.fallbackSizes.length
    ? props.fallbackSizes
    : ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Custom Size']
)

const variants = computed(() => buildTryRoomVariants(props.product, fallbackSizes.value))

const variantSignature = computed(() => variants.value
  .map((v) => [v.id, v.fabric, v.color, v.size, v.stock, v.inStock, v.image, v.price_adjustment].join(':'))
  .join('|'))

const selectedFabric = ref('')
const selectedColor = ref('')
const selectedSize = ref('')
const initialized = ref(false)
const previewOverride = ref(null)
const imageLoaded = ref(false)
const imageFailed = ref(false)

function stockFor(variant) {
  return getStockInfo(variant, productStatus.value, props.lowStockThreshold)
}

function isVariantInStock(variant) {
  return stockFor(variant).inStock
}

// ---------------------------------------------------------------------------
// Option lists derived from the variant matrix
// ---------------------------------------------------------------------------

const fabrics = computed(() => {
  const map = new Map()
  for (const v of variants.value) {
    if (!map.has(v.fabric)) {
      map.set(v.fabric, { name: v.fabric, hex: v.hex || '', image: v.image || '', inStock: false })
    }
    const entry = map.get(v.fabric)
    if (!entry.hex && v.hex) entry.hex = v.hex
    if (!entry.image && v.image) entry.image = v.image
    if (isVariantInStock(v)) entry.inStock = true
  }
  return Array.from(map.values())
})

const colors = computed(() => {
  const map = new Map()
  for (const v of variants.value) {
    if (v.fabric !== selectedFabric.value) continue
    if (!map.has(v.color)) {
      map.set(v.color, { name: v.color, hex: v.hex || '', image: v.image || '', inStock: false })
    }
    const entry = map.get(v.color)
    if (!entry.hex && v.hex) entry.hex = v.hex
    if (!entry.image && v.image) entry.image = v.image
    if (isVariantInStock(v)) entry.inStock = true
  }
  return Array.from(map.values())
})

const sizes = computed(() => {
  const matching = variants.value.filter(
    (v) => v.fabric === selectedFabric.value && v.color === selectedColor.value
  )

  const bySize = new Map()
  for (const v of matching) {
    const existing = bySize.get(v.size)
    if (!existing || (!isVariantInStock(existing) && isVariantInStock(v))) {
      bySize.set(v.size, v)
    }
  }

  const order = fallbackSizes.value
  const names = Array.from(bySize.keys()).sort((a, b) => {
    const ia = order.indexOf(a)
    const ib = order.indexOf(b)
    if (ia === -1 && ib === -1) return a.localeCompare(b)
    if (ia === -1) return 1
    if (ib === -1) return -1
    return ia - ib
  })

  return names.map((name) => {
    const variant = bySize.get(name)
    const info = stockFor(variant)
    return {
      name,
      variant,
      stockStatus: info.status,
      stockLabel: info.label,
      shortLabel: info.shortLabel,
      inStock: info.inStock,
      stock: info.stock,
    }
  })
})

const currentVariant = computed(() => variants.value.find(
  (v) => v.fabric === selectedFabric.value
    && v.color === selectedColor.value
    && v.size === selectedSize.value
) || null)

const stockInfo = computed(() => stockFor(currentVariant.value))
const available = computed(() => Boolean(currentVariant.value) && stockInfo.value.inStock)

const galleryImages = computed(() => extractGallery(props.product, props.gallery))

const displayImage = computed(() => (
  previewOverride.value
  || currentVariant.value?.image
  || props.product?.image
  || ''
))

const pricePreview = computed(() => buildPricePreview(
  props.product?.price,
  currentVariant.value?.price_adjustment || 0
))

const recommended = computed(() => String(props.recommendedSize || '').trim())

const canApplyRecommended = computed(() => {
  if (!recommended.value) return false
  if (recommended.value === selectedSize.value && available.value) return false
  return variants.value.some((v) => v.size === recommended.value && isVariantInStock(v))
})

const selectionAnnouncement = computed(() => {
  if (!currentVariant.value) return ''
  return `Previewing ${selectedFabric.value} in ${selectedColor.value}, size ${selectedSize.value}. ${stockInfo.value.label}. Total ${pricePreview.value.formatted}.`
})

// ---------------------------------------------------------------------------
// Selection resolution + persistence
// ---------------------------------------------------------------------------

function setSelection(variant) {
  selectedFabric.value = variant.fabric
  selectedColor.value = variant.color
  selectedSize.value = variant.size
  previewOverride.value = null
}

function pickForFabric(fabric) {
  const list = variants.value.filter((v) => v.fabric === fabric)
  if (!list.length) return null

  let candidates = list.filter((v) => v.color === selectedColor.value)
  if (!candidates.length) candidates = list

  // If the current colour does not exist on this fabric, lock onto the first
  // available colour for the fabric before choosing a size.
  const targetColor = candidates[0].color
  const colorCandidates = candidates.filter((v) => v.color === targetColor)

  const sameSize = colorCandidates.find((v) => v.size === selectedSize.value)
  if (sameSize && isVariantInStock(sameSize)) return sameSize

  if (recommended.value) {
    const rec = colorCandidates.find((v) => v.size === recommended.value && isVariantInStock(v))
    if (rec) return rec
  }

  return colorCandidates.find(isVariantInStock) || sameSize || colorCandidates[0] || null
}

function pickForColor(color) {
  const list = variants.value.filter(
    (v) => v.fabric === selectedFabric.value && v.color === color
  )
  if (!list.length) return null

  const sameSize = list.find((v) => v.size === selectedSize.value)
  if (sameSize && isVariantInStock(sameSize)) return sameSize

  if (recommended.value) {
    const rec = list.find((v) => v.size === recommended.value && isVariantInStock(v))
    if (rec) return rec
  }

  return list.find(isVariantInStock) || sameSize || list[0] || null
}

function findSavedVariant(saved) {
  if (!saved) return null
  const list = variants.value
  if (saved.fabric || saved.color || saved.size) {
    const byAttrs = list.find(
      (v) => v.fabric === saved.fabric && v.color === saved.color && v.size === saved.size
    )
    if (byAttrs) return byAttrs
  }
  if (saved.variantId) {
    const byId = list.find((v) => v.id === saved.variantId)
    if (byId) return byId
  }
  return null
}

function initSelection() {
  const list = variants.value
  if (!list.length) {
    initialized.value = false
    return
  }

  let variant = findSavedVariant(loadTryRoomSelection(productId.value))

  if (!variant && recommended.value) {
    variant = list.find((v) => v.size === recommended.value && isVariantInStock(v)) || null
  }
  if (!variant) {
    variant = list.find(isVariantInStock) || list[0]
  }

  setSelection(variant)
  initialized.value = true
  // Persist the resolved selection so the first visit is stable across refresh.
  persistSelection()
  emitSelection()
}

function persistSelection() {
  if (!initialized.value || !currentVariant.value) return
  saveTryRoomSelection(productId.value, {
    fabric: selectedFabric.value,
    color: selectedColor.value,
    size: selectedSize.value,
    variantId: currentVariant.value.id,
  })
}

function buildSelectionPayload() {
  const variant = currentVariant.value
  const info = stockFor(variant)
  const price = pricePreview.value
  return {
    productId: productId.value,
    variantId: variant?.id || null,
    fabric: selectedFabric.value,
    color: selectedColor.value,
    hex: variant?.hex || '',
    size: selectedSize.value,
    image: variant?.image || props.product?.image || '',
    priceAdjustment: variant?.price_adjustment || 0,
    price: price.formatted,
    priceNumber: price.total,
    basePrice: props.product?.price || '',
    currency: price.currency,
    stock: variant?.stock ?? null,
    stockStatus: info.status,
    stockLabel: info.label,
    inStock: info.inStock,
    available: info.inStock,
    recommendedSize: recommended.value || null,
  }
}

function emitSelection() {
  if (!initialized.value || !currentVariant.value) return
  emit('update:selection', buildSelectionPayload())
}

function selectFabric(fabric) {
  if (fabric === selectedFabric.value) return
  const next = pickForFabric(fabric)
  if (!next) return
  setSelection(next)
  persistSelection()
  emitSelection()
}

function selectColor(color) {
  if (color === selectedColor.value) return
  const next = pickForColor(color)
  if (!next) return
  setSelection(next)
  persistSelection()
  emitSelection()
}

function selectSize(size) {
  const target = variants.value.find(
    (v) => v.fabric === selectedFabric.value && v.color === selectedColor.value && v.size === size
  )
  if (!target) return
  if (previewOverride.value === null && selectedSize.value === size) return
  selectedSize.value = size
  previewOverride.value = null
  persistSelection()
  emitSelection()
}

function applyRecommended() {
  if (!recommended.value) return
  const matching = variants.value.find(
    (v) => v.fabric === selectedFabric.value
      && v.color === selectedColor.value
      && v.size === recommended.value
      && isVariantInStock(v)
  )
  if (matching) {
    setSelection(matching)
    persistSelection()
    emitSelection()
    return
  }
  const alt = variants.value.find((v) => v.size === recommended.value && isVariantInStock(v))
  if (alt) {
    setSelection(alt)
    persistSelection()
    emitSelection()
  }
}

// Gallery preview: shows another angle without changing the chosen variant.
function previewGalleryImage(url) {
  if (!url) return
  previewOverride.value = url
}

watch(displayImage, () => {
  imageLoaded.value = false
  imageFailed.value = false
}, { immediate: true })

// Re-initialise when the product (or its variant matrix) changes.
watch(
  () => [productId.value, variantSignature.value],
  () => initSelection(),
  { immediate: true }
)

onMounted(() => {
  // Re-emit once mounted so parents always receive the restored selection.
  emitSelection()
})

function handleImageLoad() {
  imageLoaded.value = true
  imageFailed.value = false
}

function handleImageError() {
  imageLoaded.value = true
  imageFailed.value = true
}

function handleAddToCart() {
  if (!available.value) return
  emit('add-to-cart', buildSelectionPayload())
}

function handleBook() {
  if (!available.value) return
  emit('book', buildSelectionPayload())
}

function fabricStyle(fabric) {
  if (fabric.image) return {}
  if (fabric.hex) return { backgroundColor: fabric.hex }
  return {}
}

function colorStyle(color) {
  if (color.hex) return { backgroundColor: color.hex }
  return {}
}
</script>

<template>
  <section class="try-room" aria-label="Try Room live preview">
    <!-- LIVE IMAGE STAGE -->
    <div class="try-stage" :class="{ 'is-sold-out': !available, 'has-gallery': galleryImages.length > 0 }">
      <div class="stage-backdrop" aria-hidden="true"></div>

      <div class="stage-badges">
        <span class="try-room-label">
          <span class="live-dot" aria-hidden="true"></span>
          Try Room
        </span>

        <div v-if="recommended" class="recommended-wrap">
          <button
            type="button"
            class="recommended-badge"
            title="Edit my measurements"
            @click="$emit('open-measurements')"
          >
            Recommended size: <strong>{{ recommended }}</strong>
          </button>
          <button
            v-if="canApplyRecommended"
            type="button"
            class="apply-rec-btn"
            @click="applyRecommended"
          >
            Use {{ recommended }}
          </button>
        </div>
        <button
          v-else
          type="button"
          class="recommended-badge empty"
          @click="$emit('open-measurements')"
        >
          + Add measurements
        </button>
      </div>

      <div class="stage-canvas">
        <div v-if="!imageLoaded && !imageFailed" class="stage-shimmer" aria-hidden="true"></div>

        <Transition name="stage-fade" mode="out-in">
          <img
            v-if="!imageFailed && displayImage"
            :key="displayImage"
            :src="displayImage"
            :alt="`${product.name || 'Design'} — ${selectedFabric}, ${selectedColor}, size ${selectedSize}`"
            class="stage-img"
            draggable="false"
            @load="handleImageLoad"
            @error="handleImageError"
          />
        </Transition>

        <div v-if="imageFailed" class="stage-fallback" role="img" :aria-label="`${product.name || 'Design'} preview unavailable`">
          <span class="fallback-icon" aria-hidden="true">✦</span>
          <span>Preview unavailable for this fabric</span>
        </div>

        <div v-if="previewOverride" class="stage-preview-note">
          Gallery view
          <button type="button" class="back-to-variant" @click="previewOverride = null">Back to my variant</button>
        </div>

        <div v-if="!stockInfo.inStock" class="stage-sold-out" role="status">
          Sold out in {{ selectedColor }} / {{ selectedSize }}
        </div>
      </div>

      <!-- GALLERY THUMBNAILS (supplements the static gallery) -->
      <div v-if="galleryImages.length" class="gallery-strip" aria-label="More views of this design">
        <button
          v-for="(url, index) in galleryImages"
          :key="url + index"
          type="button"
          class="gallery-thumb"
          :class="{ active: previewOverride === url }"
          :aria-label="`View gallery image ${index + 1}`"
          :aria-pressed="previewOverride === url"
          @click="previewGalleryImage(url)"
        >
          <img :src="url" alt="" loading="lazy" draggable="false" />
        </button>
      </div>

      <p class="sr-only" aria-live="polite">{{ selectionAnnouncement }}</p>
    </div>

    <!-- TRY ROOM CONTROLS -->
    <div class="try-controls">
      <!-- FABRIC -->
      <div class="control-group">
        <div class="control-heading">
          <span class="control-label">Fabric</span>
          <span class="control-value">{{ selectedFabric || '—' }}</span>
        </div>
        <div class="swatch-row fabric-row" role="radiogroup" aria-label="Choose fabric">
          <button
            v-for="fabric in fabrics"
            :key="fabric.name"
            type="button"
            role="radio"
            class="fabric-chip"
            :class="{ selected: selectedFabric === fabric.name, 'is-sold-out': !fabric.inStock }"
            :aria-checked="selectedFabric === fabric.name"
            :aria-label="`Fabric ${fabric.name}${fabric.inStock ? '' : ' (sold out)'}`"
            @click="selectFabric(fabric.name)"
          >
            <span class="fabric-swatch" :style="fabricStyle(fabric)" aria-hidden="true">
              <img v-if="fabric.image && !fabric.hex" :src="fabric.image" alt="" loading="lazy" draggable="false" />
            </span>
            <span class="fabric-name">{{ fabric.name }}</span>
          </button>
        </div>
      </div>

      <!-- COLOR -->
      <div class="control-group">
        <div class="control-heading">
          <span class="control-label">Color</span>
          <span class="control-value">{{ selectedColor || '—' }}</span>
        </div>
        <div class="swatch-row color-row" role="radiogroup" aria-label="Choose color">
          <button
            v-for="color in colors"
            :key="color.name"
            type="button"
            role="radio"
            class="color-chip"
            :class="{ selected: selectedColor === color.name, 'is-sold-out': !color.inStock }"
            :aria-checked="selectedColor === color.name"
            :aria-label="`Color ${color.name}${color.inStock ? '' : ' (sold out)'}`"
            :title="color.name"
            @click="selectColor(color.name)"
          >
            <span class="color-swatch" :style="colorStyle(color)" aria-hidden="true">
              <img v-if="color.image && !color.hex" :src="color.image" alt="" loading="lazy" draggable="false" />
              <svg v-if="selectedColor === color.name" class="swatch-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
            </span>
            <span class="color-name">{{ color.name }}</span>
          </button>
        </div>
      </div>

      <!-- SIZE + STOCK -->
      <div class="control-group">
        <div class="control-heading">
          <span class="control-label">Size</span>
          <span class="stock-pill" :class="stockInfo.status" role="status">
            <span class="stock-dot" aria-hidden="true"></span>
            {{ stockInfo.label }}
          </span>
        </div>
        <div class="size-grid" role="radiogroup" aria-label="Choose size">
          <button
            v-for="size in sizes"
            :key="size.name"
            type="button"
            role="radio"
            class="size-chip"
            :class="[size.stockStatus, { selected: selectedSize === size.name }]"
            :aria-checked="selectedSize === size.name"
            :aria-label="`Size ${size.name} — ${size.stockLabel}`"
            @click="selectSize(size.name)"
          >
            <span class="size-name">{{ size.name }}</span>
            <span class="size-stock">{{ size.shortLabel }}</span>
          </button>
        </div>
      </div>

      <!-- LIVE PRICE + ACTIONS -->
      <div class="try-footer">
        <div class="live-price">
          <div class="live-price-main">
            <span class="price-eyebrow">Live total</span>
            <Transition name="price-pop" mode="out-in">
              <span :key="pricePreview.formatted" class="price-amount">{{ pricePreview.formatted }}</span>
            </Transition>
          </div>
          <span v-if="pricePreview.adjustmentLabel" class="price-delta">
            {{ pricePreview.adjustmentLabel }} · {{ selectedFabric }} {{ selectedColor }}
          </span>
          <span v-else class="price-delta subtle">{{ selectedFabric }} · {{ selectedColor }} · {{ selectedSize }}</span>
        </div>

        <div class="try-actions">
          <button
            type="button"
            class="try-btn add-cart"
            :disabled="!available"
            @click="handleAddToCart"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            <span>Add to cart</span>
          </button>
          <button
            type="button"
            class="try-btn book"
            :disabled="!available"
            @click="handleBook"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.79 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <span>Book this design</span>
          </button>
        </div>
        <p v-if="available" class="try-hint">
          Booking opens WhatsApp pre-filled with {{ selectedFabric }}, {{ selectedColor }}, size {{ selectedSize }}.
        </p>
        <p v-else class="try-hint sold-out">
          This {{ selectedColor }} / {{ selectedSize }} variant is sold out. Pick another size or colour.
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.try-room {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--wood-deep);
  color: var(--text-primary);
}

/* ---------- Stage ---------- */
.try-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 250px;
  height: 42vh;
  max-height: 440px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 16px 18px 12px;
}

@media (min-width: 768px) {
  .try-stage {
    height: auto;
    max-height: none;
    min-height: 200px;
  }
}

.stage-backdrop {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 38%, rgba(217, 119, 6, 0.16), transparent 58%),
    linear-gradient(180deg, var(--wood-polished) 0%, var(--wood-deep) 100%);
  pointer-events: none;
}

.stage-badges {
  position: relative;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.try-room-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(13, 8, 5, 0.78);
  border: 1px solid var(--glass-border);
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-amber);
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4ADE80;
  box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.6);
  animation: live-pulse 1.8s infinite;
}

@keyframes live-pulse {
  0% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.55); }
  70% { box-shadow: 0 0 0 8px rgba(74, 222, 128, 0); }
  100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0); }
}

.recommended-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.recommended-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(217, 119, 6, 0.16);
  border: 1px solid rgba(217, 119, 6, 0.5);
  color: var(--text-amber);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
}

.recommended-badge strong {
  font-weight: 800;
  color: #FDE68A;
}

.recommended-badge.empty {
  background: rgba(13, 8, 5, 0.65);
  border-color: var(--glass-border);
  color: var(--text-muted);
}

.recommended-badge:hover,
.recommended-badge:focus-visible {
  border-color: var(--accent-amber);
  outline: none;
}

.apply-rec-btn {
  min-height: 32px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--accent-amber);
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 0 12px var(--accent-glow);
}

.apply-rec-btn:hover { filter: brightness(1.08); }

.stage-canvas {
  position: relative;
  z-index: 2;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 4px 8px;
}

.stage-shimmer {
  position: absolute;
  inset: 8% 18%;
  border-radius: 24px;
  background: linear-gradient(90deg, var(--wood-walnut) 25%, var(--wood-polished) 50%, var(--wood-walnut) 75%);
  background-size: 200% 100%;
  animation: stage-shimmer-move 1.5s infinite linear;
}

@keyframes stage-shimmer-move {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.stage-img {
  position: relative;
  z-index: 1;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 20px;
  filter: drop-shadow(0 18px 30px rgba(0, 0, 0, 0.55));
  user-select: none;
  -webkit-user-drag: none;
}

.stage-fade-enter-active,
.stage-fade-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.stage-fade-enter-from {
  opacity: 0;
  transform: scale(0.97);
}

.stage-fade-leave-to {
  opacity: 0;
  transform: scale(1.02);
}

.stage-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 28px;
  border-radius: 24px;
  border: 1px dashed var(--glass-border);
  background: rgba(13, 8, 5, 0.55);
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.fallback-icon {
  font-size: 28px;
  color: var(--accent-amber);
}

.stage-preview-note {
  position: absolute;
  z-index: 4;
  bottom: 6px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(13, 8, 5, 0.82);
  border: 1px solid var(--glass-border);
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}

.back-to-variant {
  color: var(--text-amber);
  font-size: 11px;
  font-weight: 700;
  min-height: 28px;
  padding: 4px 6px;
}

.stage-sold-out {
  position: absolute;
  z-index: 3;
  right: 14px;
  bottom: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(127, 29, 29, 0.92);
  border: 1px solid rgba(248, 113, 113, 0.55);
  color: #FEE2E2;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.gallery-strip {
  position: relative;
  z-index: 3;
  display: flex;
  justify-content: center;
  gap: 8px;
  overflow-x: auto;
  padding: 6px 2px 2px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.gallery-strip::-webkit-scrollbar { display: none; }

.gallery-thumb {
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid transparent;
  background: var(--wood-walnut);
  padding: 0;
  opacity: 0.78;
  cursor: pointer;
  transition: border-color 0.2s ease, opacity 0.2s ease, transform 0.2s ease;
}

.gallery-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.gallery-thumb:hover { opacity: 1; }

.gallery-thumb.active {
  border-color: var(--accent-amber);
  opacity: 1;
  box-shadow: 0 0 10px var(--accent-glow);
  transform: translateY(-1px);
}

/* ---------- Controls ---------- */
.try-controls {
  flex: 0 1 auto;
  max-height: 58%;
  overflow-y: auto;
  padding: 14px 18px 16px;
  background: var(--wood-walnut);
  border-top: 1px solid var(--glass-border);
  display: flex;
  flex-direction: column;
  gap: 14px;
  -webkit-overflow-scrolling: touch;
}

@media (min-width: 768px) {
  .try-controls { max-height: 58vh; }
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.control-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 22px;
}

.control-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.control-value {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-primary);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 65%;
}

/* Fabric chips */
.swatch-row {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 2px 6px;
  margin: -2px -2px 0;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  scroll-snap-type: x proximity;
}

.swatch-row::-webkit-scrollbar { display: none; }

.fabric-chip {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 6px 14px 6px 8px;
  border-radius: 999px;
  background: var(--wood-deep);
  border: 1.5px solid var(--glass-border);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  scroll-snap-align: start;
  touch-action: manipulation;
  transition: border-color 0.2s ease, color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.fabric-chip:hover { border-color: rgba(217, 119, 6, 0.65); color: var(--text-primary); }

.fabric-chip.selected {
  border-color: var(--accent-amber);
  background: rgba(217, 119, 6, 0.14);
  color: var(--text-primary);
  box-shadow: 0 0 12px rgba(217, 119, 6, 0.25);
}

.fabric-chip.is-sold-out { opacity: 0.6; }

.fabric-swatch {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  flex: 0 0 auto;
  background: linear-gradient(135deg, #D97706, #7C2D12);
  border: 1.5px solid rgba(255, 255, 255, 0.22);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.fabric-swatch img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.fabric-name {
  white-space: nowrap;
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Color swatches */
.color-chip {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 52px;
  min-height: 72px;
  padding: 4px 2px;
  border-radius: 14px;
  color: var(--text-muted);
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  scroll-snap-align: start;
  touch-action: manipulation;
  background: transparent;
  border: 1px solid transparent;
  transition: color 0.2s ease, transform 0.15s ease;
}

.color-chip:hover { color: var(--text-primary); }
.color-chip:active { transform: scale(0.96); }

.color-swatch {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 255, 255, 0.16);
  background: var(--wood-polished);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
  transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.color-swatch img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.color-chip.selected .color-swatch {
  border-color: var(--accent-amber);
  box-shadow: 0 0 0 2px var(--wood-walnut), 0 0 0 4px var(--accent-amber), 0 0 16px var(--accent-glow);
  transform: scale(1.04);
}

.color-chip.selected .color-name { color: var(--text-amber); font-weight: 800; }

.color-chip.is-sold-out .color-swatch::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, transparent 46%, rgba(239, 68, 68, 0.9) 47%, rgba(239, 68, 68, 0.9) 53%, transparent 54%);
}

.swatch-check {
  position: relative;
  z-index: 2;
  color: #fff;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.85));
}

.color-name {
  max-width: 68px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.2;
}

/* Size chips */
.stock-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.02em;
  white-space: nowrap;
  border: 1px solid transparent;
}

.stock-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.stock-pill.in-stock {
  color: #86EFAC;
  background: rgba(22, 101, 52, 0.22);
  border-color: rgba(74, 222, 128, 0.35);
}

.stock-pill.low-stock {
  color: #FCD34D;
  background: rgba(180, 83, 9, 0.22);
  border-color: rgba(251, 191, 36, 0.4);
}

.stock-pill.sold-out {
  color: #FCA5A5;
  background: rgba(127, 29, 29, 0.3);
  border-color: rgba(248, 113, 113, 0.4);
}

.size-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.size-chip {
  flex: 1 1 72px;
  min-width: 72px;
  min-height: 52px;
  padding: 6px 10px;
  border-radius: 14px;
  background: var(--wood-deep);
  border: 1.5px solid var(--glass-border);
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  cursor: pointer;
  touch-action: manipulation;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
}

.size-chip:hover { border-color: rgba(217, 119, 6, 0.65); }

.size-chip.selected {
  border-color: var(--accent-amber);
  background: rgba(217, 119, 6, 0.16);
  box-shadow: 0 0 12px rgba(217, 119, 6, 0.25);
}

.size-name {
  font-size: 14px;
  font-weight: 800;
  line-height: 1.1;
}

.size-stock {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  line-height: 1.1;
}

.size-chip.in-stock .size-stock { color: #86EFAC; }
.size-chip.low-stock .size-stock { color: #FCD34D; }
.size-chip.sold-out { opacity: 0.72; }
.size-chip.sold-out .size-name { text-decoration: line-through; color: var(--text-muted); }
.size-chip.sold-out .size-stock { color: #FCA5A5; }

/* Footer: price + actions */
.try-footer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.live-price {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.live-price-main {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.price-eyebrow {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.price-amount {
  font-family: 'JetBrains Mono', monospace;
  font-size: 19px;
  font-weight: 800;
  color: var(--price-text);
}

.price-pop-enter-active,
.price-pop-leave-active { transition: opacity 0.16s ease, transform 0.16s ease; }
.price-pop-enter-from { opacity: 0; transform: translateY(4px); }
.price-pop-leave-to { opacity: 0; transform: translateY(-4px); }

.price-delta {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-amber);
  text-align: right;
}

.price-delta.subtle {
  color: var(--text-muted);
  font-weight: 600;
}

.try-actions {
  display: grid;
  grid-template-columns: 1fr 1.25fr;
  gap: 8px;
}

.try-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 10px 12px;
  border-radius: 14px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.15s ease, filter 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
}

.try-btn:active:not(:disabled) { transform: scale(0.98); }

.try-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  box-shadow: none;
  filter: grayscale(0.4);
}

.try-btn.add-cart {
  background: var(--wood-deep);
  border: 1.5px solid var(--accent-amber);
  color: var(--text-amber);
}

.try-btn.add-cart:hover:not(:disabled) { background: rgba(217, 119, 6, 0.12); }

.try-btn.book {
  background: linear-gradient(135deg, #166534, #15803d);
  border: 1px solid rgba(74, 222, 128, 0.35);
  color: #fff;
  box-shadow: 0 0 18px rgba(22, 101, 52, 0.35);
}

.try-btn.book:hover:not(:disabled) {
  filter: brightness(1.08);
  box-shadow: 0 0 24px rgba(22, 101, 52, 0.5);
}

.try-btn:focus-visible,
.size-chip:focus-visible,
.color-chip:focus-visible,
.fabric-chip:focus-visible,
.gallery-thumb:focus-visible,
.apply-rec-btn:focus-visible,
.back-to-variant:focus-visible {
  outline: 2px solid var(--text-amber);
  outline-offset: 2px;
}

.try-hint {
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--text-muted);
  margin: 0;
}

.try-hint.sold-out { color: #FCA5A5; }

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 380px) {
  .try-actions { grid-template-columns: 1fr; }
  .try-btn { min-height: 46px; }
}

@media (prefers-reduced-motion: reduce) {
  .live-dot,
  .stage-shimmer,
  .stage-fade-enter-active,
  .stage-fade-leave-active,
  .price-pop-enter-active,
  .price-pop-leave-active {
    animation: none !important;
    transition: none !important;
  }
}
</style>
