<script setup>
import { ref, computed, watch, onMounted, h } from 'vue'
import ThreadScroller from './ThreadScroller.vue'
import TryRoom from './TryRoom.vue'
import MeasurementsForm from '../profile/MeasurementsForm.vue'
import ErrorPage from '../layout/ErrorPage.vue'
import BaseDialog from '../layout/BaseDialog.vue'
import { db } from '../../db/client'
import { useRoute } from 'vue-router'
import { useImageLoader } from '../../composables/useImageLoader'
import { useSeo } from '../../composables/useSeo'
import { encodeId } from '../../utils/id'
import {
  loadMeasurements,
  recommendSize,
  formatMeasurementSummary,
  hasMeasurements,
} from '../../utils/measurements'

const { updateSeo } = useSeo()

const props = defineProps({
  productId: {
    type: [String, Number],
    required: true
  },
  t: {
    type: Function,
    required: true
  },
  currentUserId: {
    type: String,
    required: true
  },
  userData: {
    type: Object,
    required: true
  },
  favoriteItems: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['go-back', 'go-reviews', 'go-feedback', 'toggle-favorite', 'delete', 'go-edit', 'order', 'negotiate', 'go-login', 'go-tailor', 'add-to-cart', 'go-chat', 'go-write-review'])

const route = useRoute()

// Dialog State
const dialog = ref({
  show: false,
  title: '',
  message: '',
  type: 'info',
  isConfirm: false,
  confirmText: 'OK',
  onConfirm: null
})

const showDialog = (options) => {
  dialog.value = {
    show: true,
    title: options.title || '',
    message: options.message || '',
    type: options.type || 'info',
    isConfirm: options.isConfirm || false,
    confirmText: options.confirmText || 'OK',
    onConfirm: options.onConfirm || null
  }
}

const handleDialogConfirm = () => {
  if (dialog.value.onConfirm) {
    dialog.value.onConfirm()
  }
  dialog.value.show = false
}

// Hexagon SVG Component for Tech Vibe
const Hexagon = {
  render() {
    return h('svg', {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    }, [
      h('path', { d: 'M12 2l8.66 5v10L12 22l-8.66-5V7L12 2z' })
    ])
  }
}

const product = ref(null)

watch(product, (p) => {
  if (!p) return
  const title = `${p.name} - Alfietz`
  const desc = p.description ? p.description.replace(/<[^>]*>/g, '').slice(0, 160) : 'Bespoke African craftsmanship on Alfietz.'
  const image = p.image || 'https://alfietz.shop/hero.png'
  updateSeo({
    title,
    description: desc,
    ogTitle: title,
    ogDescription: desc,
    ogImage: image,
    ogUrl: `https://alfietz.shop/product/${encodeId(p.id)}`,
    jsonld: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      image,
      description: desc,
      sku: p.id,
      offers: {
        '@type': 'Offer',
        price: p.price || '0',
        priceCurrency: 'TZS',
        availability: p.status === 'Out of Stock' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      },
    },
  })
}, { immediate: false })

const reviews = ref([])
const loading = ref(true)
const error = ref(null)
const gallery = ref([])
const hasConnected = ref(false)
const isNegotiating = ref(false)
const offerAmount = ref('')
const specialInstructions = ref('')
const isStoryExpanded = ref(false)
const [artisanImg, onArtisanImgLoad, onArtisanImgErr] = useImageLoader()
const [reviewImg, onReviewImgLoad, onReviewImgErr] = useImageLoader()

// Try Room + measurements state
const trySelection = ref(null)
const measurements = ref(loadMeasurements())
const showMeasurements = ref(false)
const showBooking = ref(false)
const bookingSelection = ref(null)
const bookingMode = ref('order')
const bookingOffer = ref('')
const bookingError = ref('')

const isOwner = computed(() => {
  return product.value && product.value.owner_id === props.currentUserId
})

const storyText = computed(() => {
  if (!product.value || !product.value.description) return ''
  return product.value.description.includes('\n\n') 
    ? product.value.description.split('\n\n').slice(1).join('\n\n') 
    : product.value.description
})

const truncatedStory = computed(() => {
  const words = storyText.value.split(/\s+/)
  if (words.length <= 10 || isStoryExpanded.value) return storyText.value
  return words.slice(0, 10).join(' ') + '...'
})

const showMoreButton = computed(() => {
  const words = storyText.value.split(/\s+/)
  return words.length > 10
})

const loadProductData = async (activeId) => {
  try {
    loading.value = true
    error.value = null
    trySelection.value = null
    gallery.value = []
    
    if (!activeId) {
      error.value = 'Product ID missing'
      return
    }

    const cacheKey = 'alfie_app_product_' + activeId
    const cachedRaw = localStorage.getItem(cacheKey)
    if (cachedRaw) {
      try {
        const cached = JSON.parse(cachedRaw)
        if (cached._ts && Date.now() - cached._ts < 1800000 && cached._data) {
          const p = cached._data
          product.value = { ...p, liked: props.favoriteItems.some(fav => fav.id === p.id), isFavorite: props.favoriteItems.some(fav => fav.id === p.id) }
          reviews.value = p._reviews || []
          if (p._gallery) gallery.value = p._gallery
          loading.value = false
        }
      } catch {}
    }

    const res = await db.runAction('get_product_details', { productId: activeId });
    
    if (!res.product) {
      error.value = 'Product not found'
      return
    }
    
    const isLiked = props.favoriteItems.some(fav => fav.id === res.product.id)
    product.value = {
      ...res.product,
      liked: isLiked, 
      isFavorite: isLiked
    }
    
    const safeJsonParse = (val) => {
      if (!val) return null
      if (typeof val === 'object') return val
      try { return JSON.parse(val) } catch { return null }
    }

    if (product.value.gallery_json) {
      gallery.value = safeJsonParse(product.value.gallery_json) || []
    }

    reviews.value = res.reviews.map(r => ({
      id: r.id,
      author: r.first_name,
      rating: r.rating,
      text: r.text,
      time: 'Recently',
      avatar: r.avatar
    }))

    localStorage.setItem(cacheKey, JSON.stringify({
      _ts: Date.now(),
      _data: {
        ...product.value,
        _reviews: reviews.value,
        _gallery: gallery.value
      }
    }))

    try {
      localStorage.setItem('alfie_app_recently_viewed', JSON.stringify(
        (() => {
          const existing = JSON.parse(localStorage.getItem('alfie_app_recently_viewed') || '[]')
          const filtered = existing.filter(v => !(v.id == activeId && v.type === 'product'))
          filtered.unshift({ id: activeId, type: 'product', name: product.value.name, image: product.value.image, timestamp: Date.now() })
          if (filtered.length > 20) filtered.length = 20
          return filtered
        })()
      ))
    } catch {}
    
  } catch (e) {
    console.error('Fetch error:', e)
    error.value = 'Failed to load heritage item'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  const activeId = route.params.id || props.productId
  await loadProductData(activeId)
})

watch(() => route.params.id, async (newId) => {
  if (newId) {
    await loadProductData(newId)
  }
})

const isGuest = computed(() => props.currentUserId === 'guest')

const recommendation = computed(() => recommendSize(measurements.value))
const recommendedSize = computed(() => recommendation.value.size || '')
const measurementSummary = computed(() => formatMeasurementSummary(measurements.value))
const hasSavedMeasurements = computed(() => hasMeasurements(measurements.value))

const trySelectionInStock = computed(() => Boolean(trySelection.value?.available))
const displayPrice = computed(() => trySelection.value?.price || product.value?.price || '')

function handleSelectionUpdate(selection) {
  trySelection.value = selection
}

function openMeasurements() {
  showMeasurements.value = true
}

function closeMeasurements() {
  showMeasurements.value = false
}

function handleMeasurementsSaved({ measurements: saved }) {
  measurements.value = saved
}

function handleMeasurementsCleared(cleared) {
  measurements.value = cleared || loadMeasurements()
}

function handleTryRoomAddToCart(selection) {
  const sel = selection || trySelection.value
  if (!sel?.available) return
  trySelection.value = sel
  emit('add-to-cart', product.value, {
    size: sel.size,
    color: sel.color,
    fabric: sel.fabric,
    variantId: sel.variantId,
    price: sel.price,
    image: sel.image,
  })
}

function handleBottomAddToCart() {
  if (!trySelectionInStock.value) return
  handleTryRoomAddToCart(trySelection.value)
}

function handleBottomOrder() {
  if (!trySelectionInStock.value) return
  connectToWhatsApp(false)
}

function buildOrderNotes() {
  const parts = []
  if (specialInstructions.value.trim()) parts.push(specialInstructions.value.trim())
  if (measurementSummary.value) parts.push(`Measurements: ${measurementSummary.value}`)
  if (recommendedSize.value) parts.push(`Recommended size: ${recommendedSize.value}`)
  return parts.join(' | ')
}

function normalizePhone(raw) {
  let cleaned = String(raw || '').replace(/[^0-9]/g, '')
  if (cleaned.startsWith('2550')) {
    cleaned = '255' + cleaned.slice(4)
  } else if (cleaned.startsWith('0')) {
    cleaned = '255' + cleaned.slice(1)
  }
  return cleaned
}

function openWhatsAppUrl(url) {
  // Robust opening: location.href is better for mobile deep links
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    window.location.href = url
  } else {
    window.open(url, '_blank')
  }
}

function buildWhatsAppMessage(selection, { withOffer = false, offerValue = 0 } = {}) {
  const buyerName = props.currentUserId === 'guest'
    ? 'A customer'
    : (props.userData?.firstName || props.userData?.username || 'A customer')
  const sellerName = product.value.owner_first_name || product.value.first_name || product.value.owner_username || 'there'

  const sparkles = "✨"
  const heartEye = "😍"
  const diamond = "🔹"
  const memo = "📝"
  const bag = "💰"
  const truck = "🚚"
  const pen = "✍️"

  let message = `Habari ${sellerName}! ${sparkles}\n\n`
  message += `My name is ${buyerName}, and I'm absolutely in love with your piece *"${product.value.name}"* on Alfietz! ${heartEye}\n\n`
  message += `I'd like to place an order with these details:\n`
  message += `${diamond} *Product:* ${product.value.name}\n`
  message += `${diamond} *Price:* ${selection.price || product.value.price}\n`
  if (selection.fabric) message += `${diamond} *Fabric:* ${selection.fabric}\n`
  message += `${diamond} *Color:* ${selection.color}\n`
  message += `${diamond} *Size:* ${selection.size}\n`

  if (selection.fabric || selection.size) {
    const notes = buildOrderNotes()
    if (notes) message += `\n${memo} *Fit & Custom Notes:* ${notes}\n`
  } else if (specialInstructions.value.trim()) {
    message += `\n${memo} *Special Requirements:* ${specialInstructions.value.trim()}\n`
  }

  if (withOffer && offerValue > 0) {
    const offerLabel = selection.currency
      ? `${selection.currency} ${offerValue.toLocaleString()}`
      : offerValue.toLocaleString()
    message += `\n${bag} *My Offer:* ${offerLabel}\n`
    message += `Would you be open to this offer? I'd love to make this heritage piece mine!\n`
  } else {
    message += `\nCould you please let me know how we can proceed with the payment and delivery? ${truck}\n`
  }

  message += `\nBest regards,\n${buyerName} ${pen}`
  return message
}

const connectToWhatsApp = (withOffer = false, selectionOverride = null) => {
  const selection = selectionOverride || trySelection.value
  if (!selection || !selection.size) {
    if (selectionOverride) bookingError.value = 'Choose a size in the Try Room first.'
    else {
      showDialog({
        title: 'Selection Required',
        message: 'Choose a fabric, color and size in the Try Room first.',
        type: 'warning'
      })
    }
    return false
  }

  if (!selection.available || product.value.status === 'Out of Stock') {
    if (selectionOverride) bookingError.value = 'Sorry, this selection is currently out of stock.'
    else {
      showDialog({
        title: 'Out of Stock',
        message: 'Sorry, this selection is currently out of stock.',
        type: 'error'
      })
    }
    return false
  }

  const phoneNumber = product.value?.sellerPhone || product.value?.whatsapp || product.value?.owner_whatsapp
  if (!phoneNumber) {
    if (selectionOverride) bookingError.value = 'Designer contact is not available right now.'
    else {
      showDialog({
        title: 'Contact Error',
        message: 'Designer contact not available',
        type: 'error'
      })
    }
    return false
  }

  let offerValue = 0
  if (withOffer) {
    const rawOffer = selectionOverride ? bookingOffer.value : offerAmount.value
    offerValue = Number(String(rawOffer).replace(/[^\d.]/g, ''))
    if (!Number.isFinite(offerValue) || offerValue <= 0) {
      if (selectionOverride) bookingError.value = 'Enter an offer amount to negotiate.'
      else {
        showDialog({
          title: 'Offer Required',
          message: 'Enter your offer amount first.',
          type: 'warning'
        })
      }
      return false
    }
  }

  const normalized = normalizePhone(phoneNumber)
  const notes = buildOrderNotes()
  const image = selection.image || product.value.image
  const message = buildWhatsAppMessage(selection, { withOffer, offerValue })

  // Save to database (signed-in users only — guests must never create orders)
  if (!isGuest.value) {
    if (withOffer) {
      const offerLabel = selection.currency
        ? `${selection.currency} ${offerValue.toLocaleString()}`
        : offerValue.toLocaleString()
      emit('negotiate', {
        itemName: product.value.name,
        tailorId: product.value.owner_id,
        offer: offerLabel,
        price: selection.price,
        size: selection.size,
        color: selection.color,
        fabric: selection.fabric,
        variantId: selection.variantId,
        notes,
        image
      });
    } else {
      emit('order', {
        itemName: product.value.name,
        tailorId: product.value.owner_id,
        price: selection.price,
        size: selection.size,
        color: selection.color,
        fabric: selection.fabric,
        variantId: selection.variantId,
        notes,
        image
      });
    }
  }

  openWhatsAppUrl(`https://wa.me/${normalized}?text=${encodeURIComponent(message)}`)

  hasConnected.value = true
  isNegotiating.value = false
  return true
}

// ---------------------------------------------------------------------------
// "Book this design" modal
// ---------------------------------------------------------------------------

function handleTryRoomBook(selection) {
  if (!selection) return
  bookingSelection.value = selection
  bookingMode.value = 'order'
  bookingOffer.value = ''
  bookingError.value = ''
  showBooking.value = true
}

function closeBooking() {
  showBooking.value = false
  bookingError.value = ''
}

function submitBooking() {
  if (!bookingSelection.value) return
  if (isGuest.value) {
    const phoneNumber = product.value?.sellerPhone || product.value?.whatsapp || product.value?.owner_whatsapp
    if (!phoneNumber) {
      bookingError.value = 'Designer contact is not available right now.'
      return
    }
    const message = buildWhatsAppMessage(bookingSelection.value, { withOffer: false })
    openWhatsAppUrl(`https://wa.me/${normalizePhone(phoneNumber)}?text=${encodeURIComponent(message)}`)
    showBooking.value = false
    return
  }
  const ok = connectToWhatsApp(bookingMode.value === 'negotiate', bookingSelection.value)
  if (ok) showBooking.value = false
}

function goLoginFromBooking() {
  showBooking.value = false
  emit('go-login')
}

const handleDelete = () => {
  showDialog({
    title: 'Delete Item',
    message: 'Are you sure you want to delete this heritage item? This action cannot be undone.',
    type: 'warning',
    isConfirm: true,
    confirmText: 'Delete',
    onConfirm: () => {
      emit('delete', product.value.id)
    }
  })
}

const shareToWhatsApp = () => {
  const text = `Check out this incredible heritage piece: "${product.value.name}" on Alfietz! ✨\n\n${window.location.href}`
  const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`
  
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    window.location.href = url
  } else {
    window.open(url, '_blank')
  }
}

const shareProduct = async () => {
  const shareData = {
    title: `Alfietz - ${product.value.name}`,
    text: `Check out this incredible heritage piece: "${product.value.name}" on Alfietz!`,
    url: window.location.href
  }

  try {
    if (navigator.share) {
      await navigator.share(shareData)
    } else {
      await navigator.clipboard.writeText(window.location.href)
      showDialog({
        title: 'Link Copied',
        message: 'Link copied to heritage clipboard! Share it with your tribe.',
        type: 'success'
      })
    }
  } catch (err) {
    console.error('Sharing failed:', err)
  }
}
</script>

<template>
  <div v-if="loading" class="product-page skeleton-mode">
    <!-- Floating Heritage Status -->
    <div class="heritage-status-overlay">
      <div class="status-badge">
        <div class="status-icon-pulse">🧩</div>
        <span class="status-text">Deciphering Heritage...</span>
      </div>
    </div>

    <div class="layout-container">
      <div class="content-section">
        <div class="header-row">
          <div class="skeleton-title-large"></div>
          <div class="skeleton-pill"></div>
        </div>
        
        <div class="skeleton-color-section">
          <div class="skeleton-label-small"></div>
          <div class="skeleton-swatches">
            <div v-for="i in 4" :key="i" class="skeleton-swatch"></div>
          </div>
        </div>

        <div class="skeleton-specs">
          <div v-for="i in 2" :key="i" class="skeleton-spec-item">
            <div class="skeleton-label-mini"></div>
            <div class="skeleton-value"></div>
          </div>
        </div>

        <div class="skeleton-selection">
          <div class="skeleton-label-small"></div>
          <div class="skeleton-sizes">
            <div v-for="i in 6" :key="i" class="skeleton-size"></div>
          </div>
        </div>

        <div class="skeleton-story">
          <div class="skeleton-label-small"></div>
          <div class="skeleton-text-block"></div>
          <div class="skeleton-text-block short"></div>
        </div>
      </div>
      
      <div class="image-section skeleton-image-area">
        <div class="skeleton-top-bar">
          <div class="skeleton-back-btn"></div>
          <div class="skeleton-actions">
            <div class="skeleton-action-icon"></div>
            <div class="skeleton-action-icon"></div>
          </div>
        </div>
        <div class="skeleton-main-img"></div>
      </div>
    </div>
  </div>
  
  <ErrorPage v-else-if="error" :code="404" title="Product Not Found" :message="error" :t="t" @navigate="$emit('navigate', 'home')" />

  <div v-else-if="product" class="product-page animate-fade">
    <div class="layout-container">
      <!-- DETAILS SECTION (Left on PC) -->
      <div class="content-section">
        <div class="header-row">
          <div class="title-group">
            <h1 class="product-title">{{ product.name }}</h1>
            <div v-if="product.status === 'Out of Stock'" class="out-of-stock-tag">Out of Stock</div>
          </div>
          <div class="price-pill">
            <span class="price-value">{{ displayPrice }}</span>
          </div>
        </div>

        <div class="category-module">
          <span class="category-label">{{ product.categoryName }}</span>
        </div>

        <!-- Artisan Section -->
        <div class="artisan-section-mini" @click="$emit('go-tailor', { id: product.owner_id, username: product.owner_username, first_name: product.owner_first_name || product.first_name, avatar: product.owner_avatar })">
          <div class="heritage-img" :class="{ loaded: artisanImg }"><div class="heritage-img-shimmer"></div><img :src="product.owner_avatar" class="artisan-avatar-mini" loading="lazy" @load="onArtisanImgLoad" @error="onArtisanImgErr" /></div>
          <div class="artisan-info-mini">
            <span class="artisan-label">Sold by</span>
            <span class="artisan-name">{{ product.owner_first_name || product.first_name || product.owner_username }}</span>
          </div>
          <button class="view-artisan-btn">
            View Profile
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
        
        <div class="specs-grid">
          <div class="spec-item">
            <span class="spec-label">Material</span>
            <span class="spec-value">{{ product.description.includes('Material:') ? product.description.split('\n')[0].replace('Material: ', '') : 'Silk, Premium Cotton' }}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Availability</span>
            <span class="spec-value" :class="{ 'text-error': product.status === 'Out of Stock' }">{{ product.status }}</span>
          </div>
        </div>

        <!-- Measurements (fit profile lives in localStorage, guest-friendly) -->
        <div class="measurements-card">
          <div class="measurements-card-head">
            <div>
              <h3 class="section-title">My Measurements</h3>
              <p class="measurements-card-sub">Saved on this device — no account needed.</p>
            </div>
            <button type="button" class="measurements-open-btn" @click="openMeasurements">
              {{ hasSavedMeasurements ? 'Edit' : 'Add measurements' }}
            </button>
          </div>
          <template v-if="hasSavedMeasurements">
            <p class="measurements-summary">{{ measurementSummary || 'Measurements saved on this device.' }}</p>
            <div v-if="recommendation.size" class="measurements-rec">
              <span class="measurements-rec-badge" :class="{ custom: recommendation.needsCustom }">
                Recommended size: {{ recommendation.size }}
              </span>
              <span class="measurements-rec-reason">{{ recommendation.reason }}</span>
            </div>
            <p v-else class="measurements-rec-reason">{{ recommendation.reason }}</p>
          </template>
          <p v-else class="measurements-empty-copy">
            Add your chest and waist to get a personalised size recommendation in the Try Room.
          </p>
        </div>

        <!-- The Story (Moved here) -->
        <div class="story-section compact">
          <h4 class="story-label">The Story</h4>
          <p class="description">
            {{ truncatedStory }}
            <button 
              v-if="showMoreButton" 
              class="more-btn" 
              @click="isStoryExpanded = !isStoryExpanded"
            >
              {{ isStoryExpanded ? 'less' : 'more' }}
            </button>
          </p>
        </div>

        <!-- Special Instructions -->
        <div class="selection-section">
          <h3 class="section-title">Special Requirements</h3>
          <textarea 
            v-model="specialInstructions" 
            placeholder="e.g. Extra baggy fit, specific length, or custom notes..."
            class="requirements-textarea"
          ></textarea>
        </div>

        <div class="reviews-section">
          <div class="section-header-row">
            <div class="section-title-group">
              <h3 class="section-title">Heritage Reviews</h3>
              <div v-if="reviews.length > 0" class="rating-badge-summary">
                <span class="avg-val">{{ (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1) }}</span>
                <span class="star-mini">★</span>
                <span class="count-val">({{ reviews.length }})</span>
              </div>
            </div>
            <button v-if="reviews.length > 0" class="view-all-link" @click="$emit('go-reviews')">
              See all reviews →
            </button>
          </div>
          
          <div v-if="!reviews.length" class="no-reviews-box">
            <div class="empty-icon-mini">✨</div>
            <p class="no-reviews-text">No reviews yet. Be the first to share your experience!</p>
            <button class="write-first-btn" @click="$emit('go-write-review')">Write a Review</button>
          </div>
          
          <div v-else class="review-preview-list">
            <div v-for="review in reviews.slice(0, 3)" :key="review.id" class="review-item-modern">
              <div class="review-item-header">
                <div class="heritage-img" :class="{ loaded: reviewImg }"><div class="heritage-img-shimmer"></div><img :src="review.avatar || 'https://i.pravatar.cc/150?u=' + review.author" class="review-avatar-modern" loading="lazy" @load="onReviewImgLoad" @error="onReviewImgErr" /></div>
                <div class="review-info-modern">
                  <div class="author-row-modern">
                    <span class="review-author-modern">{{ review.author }}</span>
                    <span class="verified-dot"></span>
                  </div>
                  <div class="star-rating mini-modern">
                    <span v-for="n in 5" :key="n" class="star" :class="n <= review.rating ? 'filled' : 'empty'">★</span>
                  </div>
                </div>
                <span class="review-date-modern">{{ review.time }}</span>
              </div>
              <p class="review-text-modern">{{ review.text }}</p>
            </div>
          </div>
        </div>

        <!-- Designs Like This (Thread scroller) -->
        <ThreadScroller
          :product-id="product.id"
          :limit="12"
          title="Designs like this"
          :favorite-items="favoriteItems"
          @toggle-like="(p) => $emit('toggle-favorite', p)"
        />

        <!-- Padding for sticky bottom bar -->
        <div class="bottom-spacer"></div>
      </div>

      <!-- IMAGE SECTION (Right on PC) — Try Room live preview -->
      <div class="image-section try-room-section">
        <div class="top-bar">
          <button class="back-btn" @click="$emit('go-back')">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <div class="action-btns">
            <button v-if="isOwner" class="icon-btn edit-btn-top" @click="$emit('go-edit', product)">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-amber)" stroke-width="2.5"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button v-if="isOwner" class="icon-btn delete-btn" @click="handleDelete">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C62828" stroke-width="2.5"><path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
            <button class="icon-btn wa-share-btn" @click="shareToWhatsApp" title="Share to WhatsApp">
              <i class="fab fa-whatsapp"></i>
            </button>
            <button class="icon-btn fav-btn" @click="$emit('toggle-favorite', product)">

              <svg v-if="product.liked" width="20" height="20" viewBox="0 0 24 24" fill="var(--accent-amber)" stroke="var(--accent-amber)" stroke-width="2" class="filled"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
              <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-amber)" stroke-width="2.5" class="unfilled"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            </button>
          </div>
        </div>

        <TryRoom
          :product="product"
          :recommended-size="recommendedSize"
          :gallery="gallery"
          @update:selection="handleSelectionUpdate"
          @add-to-cart="handleTryRoomAddToCart"
          @book="handleTryRoomBook"
          @open-measurements="openMeasurements"
        />
      </div>
    </div>

    <!-- Fixed Bottom Action Bar -->
    <div class="bottom-action-bar">
      <!-- Negotiation Mode -->
      <div v-if="isNegotiating" class="negotiation-bar animate-fade">
        <div class="input-wrapper">
          <span class="currency-symbol">TSh</span>
          <input 
            type="number" 
            v-model="offerAmount" 
            placeholder="Your Offer" 
            class="offer-input"
          />
        </div>
        <button class="send-offer-btn" @click="connectToWhatsApp(true)">
          Send Offer
        </button>
        <button class="cancel-btn" @click="isNegotiating = false">✕</button>
      </div>

      <!-- Default Actions -->
      <div v-else class="action-wrapper animate-fade">
        <div v-if="currentUserId === 'guest'" class="guest-action-box">
          <button class="join-tribe-cta" @click="$emit('go-login')">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            Join the Tribe to Connect
          </button>
        </div>
        <div v-else class="action-grid">
          <button class="chat-btn-action" @click="$emit('go-chat', product.owner_id)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 1 1-7.6-13.4 8.38 8.38 0 0 1 3.8.9L21 3z"/></svg>
            Chat
          </button>
          <button class="negotiate-btn" @click="isNegotiating = true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>
            Negotiate
          </button>
          <button 
            class="add-cart-btn" 
            :class="{ disabled: !trySelectionInStock }"
            :aria-disabled="!trySelectionInStock"
            @click="handleBottomAddToCart"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
          </button>
          <button 
            class="connect-btn" 
            :class="{ disabled: !trySelectionInStock }"
            :aria-disabled="!trySelectionInStock"
            @click="handleBottomOrder"
          >
            Order
            <svg v-if="trySelectionInStock" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.79 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          </button>
        </div>
      </div>
    </div>

    <!-- Heritage Share & Delete Dialog -->
    <div class="share-trigger-overlay md-hidden">
       <button class="fab-btn share-fab" @click="shareProduct">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
       </button>
    </div>

    <!-- Body Measurements Modal -->
    <Teleport to="body">
      <div v-if="showMeasurements" class="pd-modal-overlay" @click.self="closeMeasurements">
        <div class="pd-modal" role="dialog" aria-modal="true" aria-labelledby="pd-measurements-title">
          <div class="pd-modal-head">
            <div>
              <span class="pd-modal-eyebrow">Try Room fit profile</span>
              <h2 id="pd-measurements-title" class="pd-modal-title">Body Measurements</h2>
            </div>
            <button type="button" class="pd-modal-close" aria-label="Close measurements" @click="closeMeasurements">✕</button>
          </div>
          <MeasurementsForm
            :initial-measurements="measurements"
            show-cancel
            @saved="handleMeasurementsSaved"
            @cleared="handleMeasurementsCleared"
            @cancel="closeMeasurements"
          />
          <div class="pd-modal-foot">
            <button type="button" class="pd-modal-done" @click="closeMeasurements">Done</button>
          </div>
        </div>
      </div>

      <!-- Book This Design Modal -->
      <div v-if="showBooking && bookingSelection" class="pd-modal-overlay" @click.self="closeBooking">
        <div class="pd-modal" role="dialog" aria-modal="true" aria-labelledby="pd-booking-title">
          <div class="pd-modal-head">
            <div>
              <span class="pd-modal-eyebrow">Your Try Room selection</span>
              <h2 id="pd-booking-title" class="pd-modal-title">Book this design</h2>
            </div>
            <button type="button" class="pd-modal-close" aria-label="Close booking" @click="closeBooking">✕</button>
          </div>

          <div class="booking-summary">
            <div class="booking-row"><span>Design</span><strong>{{ product.name }}</strong></div>
            <div class="booking-row"><span>Fabric</span><strong>{{ bookingSelection.fabric }}</strong></div>
            <div class="booking-row"><span>Color</span><strong>{{ bookingSelection.color }}</strong></div>
            <div class="booking-row"><span>Size</span><strong>{{ bookingSelection.size }}</strong></div>
            <div class="booking-row total"><span>Total</span><strong class="booking-price">{{ bookingSelection.price }}</strong></div>
          </div>

          <div v-if="measurementSummary || recommendedSize" class="booking-measurements">
            <span class="booking-measurements-label">Saved on this device</span>
            <span v-if="measurementSummary">{{ measurementSummary }}</span>
            <span v-if="recommendedSize" class="booking-rec">Recommended size: {{ recommendedSize }}</span>
          </div>

          <template v-if="!isGuest">
            <div class="booking-mode-tabs" role="tablist" aria-label="Booking mode">
              <button
                type="button"
                role="tab"
                class="booking-tab"
                :class="{ active: bookingMode === 'order' }"
                :aria-selected="bookingMode === 'order'"
                @click="bookingMode = 'order'; bookingError = ''"
              >
                Place order
              </button>
              <button
                type="button"
                role="tab"
                class="booking-tab"
                :class="{ active: bookingMode === 'negotiate' }"
                :aria-selected="bookingMode === 'negotiate'"
                @click="bookingMode = 'negotiate'; bookingError = ''"
              >
                Negotiate price
              </button>
            </div>

            <div v-if="bookingMode === 'negotiate'" class="booking-offer-row">
              <label for="booking-offer" class="booking-label">
                Your offer{{ bookingSelection.currency ? ` (${bookingSelection.currency})` : '' }}
              </label>
              <input
                id="booking-offer"
                v-model="bookingOffer"
                type="number"
                inputmode="decimal"
                class="booking-offer-input"
                placeholder="Enter amount"
                @input="bookingError = ''"
              />
            </div>

            <p v-if="bookingError" class="booking-error" role="alert">{{ bookingError }}</p>

            <div class="booking-actions">
              <button type="button" class="booking-primary" @click="submitBooking">
                {{ bookingMode === 'negotiate' ? 'Send offer via WhatsApp' : 'Place order & open WhatsApp' }}
              </button>
              <button type="button" class="booking-secondary" @click="closeBooking">Cancel</button>
            </div>
          </template>

          <template v-else>
            <p class="booking-guest-note">
              You're browsing as a guest. Send this fitted variant straight to the designer
              on WhatsApp, or sign in to save the order to your account.
            </p>
            <p v-if="bookingError" class="booking-error" role="alert">{{ bookingError }}</p>
            <div class="booking-actions">
              <button type="button" class="booking-primary" @click="submitBooking">Enquire via WhatsApp</button>
              <button type="button" class="booking-secondary" @click="goLoginFromBooking">Sign in to book</button>
            </div>
          </template>
        </div>
      </div>
    </Teleport>

    <!-- Custom Global Dialog -->
    <BaseDialog 
      :show="dialog.show"
      :title="dialog.title"
      :message="dialog.message"
      :type="dialog.type"
      :is-confirm="dialog.isConfirm"
      :confirm-text="dialog.confirmText"
      @close="dialog.show = false"
      @confirm="handleDialogConfirm"
      @cancel="dialog.show = false"
    />
  </div>
</template>

<style scoped>
/* Heritage Status Overlay */
.heritage-status-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  pointer-events: none;
}

.status-badge {
  background: rgba(13, 8, 5, 0.8);
  backdrop-filter: blur(12px);
  padding: 16px 24px;
  border-radius: 100px;
  border: 1px solid var(--accent-amber);
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 10px 40px rgba(0,0,0,0.5), 0 0 20px var(--accent-glow);
  animation: badgePop 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

.status-icon-pulse {
  font-size: 20px;
  animation: iconPulse 1.5s ease-in-out infinite;
}

.status-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-amber);
  letter-spacing: 1px;
}

@keyframes badgePop {
  from { transform: scale(0.8) translateY(20px); opacity: 0; }
  to { transform: scale(1) translateY(0); opacity: 1; }
}

@keyframes iconPulse {
  0% { transform: scale(1); filter: drop-shadow(0 0 0px var(--accent-amber)); }
  50% { transform: scale(1.2); filter: drop-shadow(0 0 10px var(--accent-amber)); }
  100% { transform: scale(1); filter: drop-shadow(0 0 0px var(--accent-amber)); }
}

/* Skeleton Loading Animation */
.skeleton-mode {
  pointer-events: none;
  background: var(--wood-deep);
}

.skeleton-title-large { width: 60%; height: 32px; background: var(--wood-walnut); border-radius: 8px; }
.skeleton-pill { width: 100px; height: 40px; background: var(--wood-walnut); border-radius: 20px; }

.skeleton-color-section { margin-top: 32px; }
.skeleton-label-small { width: 150px; height: 16px; background: var(--wood-walnut); border-radius: 4px; margin-bottom: 16px; }
.skeleton-swatches { display: flex; gap: 12px; }
.skeleton-swatch { width: 48px; height: 48px; border-radius: 12px; background: var(--wood-walnut); }

.skeleton-specs { display: flex; gap: 40px; margin-top: 32px; }
.skeleton-spec-item { flex: 1; }
.skeleton-label-mini { width: 60px; height: 10px; background: var(--wood-walnut); border-radius: 2px; margin-bottom: 8px; }
.skeleton-value { width: 100%; height: 16px; background: var(--wood-walnut); border-radius: 4px; }

.skeleton-selection { margin-top: 32px; }
.skeleton-sizes { display: flex; flex-wrap: wrap; gap: 8px; }
.skeleton-size { width: 50px; height: 36px; border-radius: 10px; background: var(--wood-walnut); }

.skeleton-story { margin-top: 32px; }
.skeleton-text-block { width: 100%; height: 14px; background: var(--wood-walnut); border-radius: 4px; margin-bottom: 8px; }
.skeleton-text-block.short { width: 70%; }

.skeleton-image-area { background: var(--wood-deep) !important; display: flex; flex-direction: column; }
.skeleton-top-bar { position: absolute; top: 24px; left: 24px; right: 24px; display: flex; justify-content: space-between; z-index: 10; }
.skeleton-back-btn { width: 44px; height: 44px; border-radius: 50%; background: var(--wood-walnut); }
.skeleton-actions { display: flex; gap: 12px; }
.skeleton-action-icon { width: 44px; height: 44px; border-radius: 50%; background: var(--wood-walnut); }
.skeleton-main-img { width: 70%; height: 60%; background: var(--wood-walnut); border-radius: 24px; margin: auto; }

/* Shimmer Effect */
.skeleton-mode [class*="skeleton-"] {
  position: relative;
  overflow: hidden;
  background-color: rgba(255, 255, 255, 0.03) !important;
}

.skeleton-mode [class*="skeleton-"]::after {
  content: "";
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  transform: translateX(-100%);
  background-image: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0) 0,
    rgba(255, 255, 255, 0.05) 20%,
    rgba(255, 255, 255, 0.1) 60%,
    rgba(255, 255, 255, 0)
  );
  animation: shimmer 2s infinite;
}

@keyframes shimmer {
  100% {
    transform: translateX(100%);
  }
}

.title-group { display: flex; flex-direction: column; gap: 8px; }
.out-of-stock-tag { background: #EF4444; color: white; padding: 4px 12px; border-radius: 8px; font-size: 12px; font-weight: 800; width: fit-content; text-transform: uppercase; margin-bottom: 8px; }

.selection-section { margin-bottom: 24px; }
.size-options { display: flex; flex-wrap: wrap; gap: 8px; }
.size-btn { 
  background: var(--wood-walnut); 
  border: 1px solid var(--glass-border); 
  color: var(--text-muted); 
  padding: 8px 14px; 
  border-radius: 10px; 
  font-weight: 700; 
  cursor: pointer; 
  transition: all 0.2s; 
  font-size: 12px;
  min-width: 44px;
  text-align: center;
}
.size-btn.selected { background: var(--accent-amber); color: white; border-color: var(--accent-amber); box-shadow: 0 0 10px var(--accent-glow); }

.requirements-textarea {
  width: 100%;
  min-height: 100px;
  background: var(--input-bg);
  border: 2px solid var(--input-border);
  border-radius: 12px;
  padding: 16px;
  color: var(--input-text);
  font-size: 15px;
  outline: none;
  resize: vertical;
  transition: all 0.3s ease;
}

.requirements-textarea::placeholder {
  color: var(--input-placeholder);
}

.requirements-textarea:focus {
  border-color: var(--accent-amber);
  box-shadow: 0 0 15px var(--accent-glow);
}

.color-section { margin-bottom: 40px; }
.color-options { display: flex; flex-wrap: wrap; gap: 20px; }
.color-option-wrapper { display: flex; flex-direction: column; align-items: center; gap: 8px; cursor: pointer; }
.color-name-label { font-size: 11px; color: var(--text-muted); font-weight: 600; max-width: 60px; text-align: center; line-height: 1.2; }
.variant-oos { font-size: 9px; color: #EF4444; font-weight: 800; text-transform: uppercase; }

.color-swatch { 
  width: 48px; 
  height: 48px; 
  border-radius: 14px; 
  border: 3px solid transparent; 
  cursor: pointer; 
  transition: all 0.3s; 
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.color-swatch.selected { border-color: var(--accent-amber); box-shadow: 0 0 15px var(--accent-glow); transform: scale(1.1); }
.color-swatch.out-of-stock { opacity: 0.5; position: relative; }
.color-swatch.out-of-stock::after { content: ''; position: absolute; top: 50%; left: 0; width: 100%; height: 2px; background: #EF4444; transform: translateY(-50%) rotate(-45deg); }
.color-swatch.has-image { border-width: 2px; }

.variant-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.story-section.compact { 
  margin-bottom: 24px; 
}

.story-label {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 8px 0;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.more-btn {
  background: none;
  border: none;
  color: var(--accent-amber);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  padding: 0 4px;
  text-transform: lowercase;
}

.more-btn:hover {
  text-decoration: underline;
}

.text-error { color: #EF4444 !important; }
.connect-btn.disabled { background: #4B5563 !important; cursor: not-allowed; opacity: 0.7; }

.loading-container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
}

.spinner-outer {
  position: relative;
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.spinner-hex {
  width: 100%;
  height: 100%;
  color: var(--accent-amber);
  opacity: 0.8;
}

.loading-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  letter-spacing: 2px;
  color: var(--text-muted);
}

.product-page { min-height: 100vh; background: transparent; }

.layout-container {
  display: flex;
  flex-direction: column-reverse; /* Image on top for mobile */
}

@media (min-width: 768px) {
  .layout-container {
    flex-direction: row;
    height: 100vh;
    overflow: hidden;
  }
}

.image-section {
  position: relative;
  height: 60vh; /* Taller for mobile impact */
  background: var(--wood-deep);
  border-radius: 0 0 40px 40px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 10px 30px rgba(0,0,0,0.4);
}

@media (min-width: 768px) {
  .image-section {
    flex: 0 0 45%; 
    max-width: 600px;
    height: 100%;
    border-radius: 0;
    order: 2; /* Product on Right on Desktop */
  }
}

.top-bar {
  position: absolute;
  top: 24px;
  left: 20px;
  right: 24px;
  z-index: 10;
  display: flex;
  justify-content: space-between;
}

.mobile-top-bar {
  margin-bottom: 24px;
}

.back-btn-float {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: 50%;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  -webkit-tap-highlight-color: transparent;
}

.desktop-only { display: none; }
@media (min-width: 768px) {
  .desktop-only { display: flex; }
  .md-hidden { display: none; }
}

.action-btns {
  display: flex;
  gap: 12px;
}

.main-image-container {
  width: 100%;
  height: 100%;
  padding: 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  position: relative;
}

.image-gallery-nav {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 8px;
  width: 100%;
  justify-content: center;
  scrollbar-width: none;
}

.image-gallery-nav::-webkit-scrollbar { display: none; }

.thumb-wrapper {
  width: 60px;
  height: 60px;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid transparent;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.2s;
  -webkit-tap-highlight-color: transparent;
}

.thumb-wrapper.active {
  border-color: var(--accent-amber);
  box-shadow: 0 0 10px var(--accent-glow);
}

.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.main-img-shimmer {
  position: absolute;
  inset: 0;
  border-radius: 12px;
  background: linear-gradient(90deg, var(--wood-walnut) 25%, var(--wood-polished) 50%, var(--wood-walnut) 75%);
  background-size: 200% 100%;
  animation: img-pulse 1.5s infinite linear;
  z-index: 1;
}

.main-image {
  max-width: 100%;
  max-height: 80%; 
  object-fit: contain;
  opacity: 0;
  transition: opacity 0.4s ease, transform 0.5s ease;
}

.main-image.img-reveal {
  opacity: 1;
}

.img-loaded .main-img-shimmer {
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

@keyframes img-pulse {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.content-section {
  padding: 32px 24px 140px 24px; /* Space for sticky bar */
  max-width: 800px;
  margin: 0 auto;
}

@media (min-width: 768px) {
  .content-section {
    flex: 1;
    height: 100%;
    overflow-y: auto;
    padding: 60px 60px;
    margin: 0;
    max-width: none;
    order: 1; /* Details on Left on Desktop */
  }
}

.header-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
  gap: 16px;
}

.product-title {
  font-size: 24px;
  font-weight: 800;
  color: var(--text-amber);
  line-height: 1.2;
}

.price-pill {
  background: var(--price-bg);
  border: 1px solid var(--price-border);
  padding: 10px 16px;
  border-radius: 30px;
  box-shadow: 0 0 20px rgba(74, 222, 128, 0.1);
}

.price-value {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 800;
  color: var(--price-text);
  font-size: 16px;
}

.category-module {
  margin-bottom: 32px;
}

.category-label {
  display: inline-block;
  padding: 6px 16px;
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: 12px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-amber);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.artisan-section-mini {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: 16px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 32px;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.artisan-section-mini:hover {
  border-color: var(--accent-amber);
  background: var(--wood-polished);
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0,0,0,0.3);
}

.artisan-avatar-mini {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
  border: 1.5px solid var(--glass-border);
}

.artisan-info-mini {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.artisan-label {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--text-muted);
  letter-spacing: 0.5px;
}

.artisan-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}

.view-artisan-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(217, 164, 4, 0.1);
  border: 1px solid rgba(217, 164, 4, 0.2);
  color: var(--accent-amber);
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.view-artisan-btn:hover {
  background: var(--accent-amber);
  color: white;
}

.specs-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 40px;
}

.spec-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.spec-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--text-muted);
  letter-spacing: 1px;
}

.spec-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.section-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 16px;
}

.section-title.small {
  font-size: 14px;
  margin-bottom: 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.compact-colors {
  margin-bottom: 24px;
}

.description {
  font-size: 15px;
  line-height: 1.8;
  color: var(--text-muted);
}

.section-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.section-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rating-badge-summary {
  background: rgba(217, 164, 4, 0.1);
  padding: 4px 10px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  gap: 4px;
  border: 1px solid rgba(217, 164, 4, 0.2);
}

.avg-val {
  font-size: 14px;
  font-weight: 800;
  color: var(--accent-amber);
}

.star-mini {
  color: var(--accent-amber);
  font-size: 12px;
}

.count-val {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.view-all-link {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent-amber);
  background: none;
  border: none;
  cursor: pointer;
}

.no-reviews-box {
  background: var(--wood-walnut);
  border: 1px dashed var(--glass-border);
  border-radius: 24px;
  padding: 40px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.empty-icon-mini {
  font-size: 24px;
  opacity: 0.8;
}

.no-reviews-text {
  font-size: 14px;
  color: var(--text-muted);
  font-style: italic;
  margin: 0;
}

.write-first-btn {
  background: var(--wood-deep);
  border: 1px solid var(--accent-amber);
  color: var(--accent-amber);
  padding: 8px 16px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 8px;
  transition: all 0.2s;
}

.write-first-btn:hover {
  background: var(--accent-amber);
  color: white;
}

.review-preview-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.review-item-modern {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: 20px;
  padding: 16px;
  transition: transform 0.2s;
}

.review-item-modern:hover {
  border-color: rgba(217, 164, 4, 0.2);
}

.review-item-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.review-avatar-modern {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  object-fit: cover;
  border: 1.5px solid var(--glass-border);
}

.review-info-modern {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.author-row-modern {
  display: flex;
  align-items: center;
  gap: 6px;
}

.review-author-modern {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}

.verified-dot {
  width: 6px;
  height: 6px;
  background: #10B981;
  border-radius: 50%;
}

.star-rating.mini-modern .star {
  font-size: 12px;
}

.star.filled { color: var(--accent-amber); }
.star.empty { color: rgba(255, 255, 255, 0.1); }

.review-date-modern {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.review-text-modern {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.similar-products-section {
  margin-top: 48px;
}

.similar-scroll-container {
  display: flex;
  gap: 16px;
  overflow-x: auto;
  padding: 4px 4px 24px 4px;
  margin: 0 -4px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.similar-scroll-container::-webkit-scrollbar {
  display: none;
}

.similar-card {
  width: 180px;
  flex-shrink: 0;
  height: auto;
  border-radius: 24px;
}

.similar-card :deep(.image-wrapper) {
  width: 100%;
  height: 180px;
  border-radius: 24px 24px 0 0;
}

.similar-card :deep(.product-details) {
  padding: 16px;
  gap: 12px;
}

.similar-card :deep(.product-name) {
  font-size: 13px;
  -webkit-line-clamp: 1;
}

.similar-card :deep(.price-row) {
  margin-top: 0;
}

.similar-card :deep(.add-btn) {
  display: none; /* Simplify for similar items */
}

.bottom-spacer {
  height: 120px;
}

.bottom-action-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  width: 100%;
  padding: 16px 20px 32px 20px; /* Safe area padding */
  background: var(--glass-bg);
  backdrop-filter: blur(40px);
  border-top: 1px solid var(--glass-border);
  z-index: 1000;
  box-shadow: 0 -10px 30px rgba(0,0,0,0.5);
  display: flex;
  justify-content: center;
}

.action-grid {
  display: grid;
  grid-template-columns: 0.8fr 1fr 0.8fr 1.5fr;
  gap: 8px;
  width: 100%;
  max-width: 800px;
}

@media (min-width: 768px) {
  .action-grid {
    gap: 12px;
  }
}

.chat-btn-action, .add-cart-btn {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  color: var(--text-primary);
  border-radius: 20px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  min-height: 56px;
  font-size: 14px;
  -webkit-tap-highlight-color: transparent;
}

.add-cart-btn {
  color: var(--accent-amber);
}

.add-cart-btn.disabled {
  background: #4B5563 !important; 
  cursor: not-allowed; 
  opacity: 0.7; 
  color: var(--text-muted);
}

.negotiate-btn {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  color: var(--text-amber);
  border-radius: 20px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  min-height: 56px;
  font-size: 14px;
  -webkit-tap-highlight-color: transparent;
}

.connect-btn {
  background: linear-gradient(135deg, #166534, #15803d);
  color: white;
  border: none;
  border-radius: 20px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
  min-height: 56px;
  font-size: 15px;
  box-shadow: 0 0 20px rgba(22, 101, 52, 0.3);
  -webkit-tap-highlight-color: transparent;
}

.negotiation-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 600px;
}

.input-wrapper {
  position: relative;
  flex: 1;
}

.currency-symbol {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  font-weight: 800;
  color: var(--accent-amber);
}

.offer-input {
  width: 100%;
  background: var(--input-bg);
  border: 1px solid var(--accent-amber);
  border-radius: 20px;
  padding: 16px 20px 16px 48px;
  color: white;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 700;
  outline: none;
  min-height: 56px;
  font-size: 16px; /* No zoom */
}

.send-offer-btn {
  background: var(--accent-amber);
  color: white;
  padding: 0 24px;
  height: 56px;
  border-radius: 20px;
  font-weight: 800;
  box-shadow: 0 0 20px var(--accent-glow);
}

.cancel-btn {
  width: 56px;
  height: 56px;
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: 50%;
  color: var(--text-muted);
  font-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.guest-action-box {
  width: 100%;
  max-width: 600px;
  display: flex;
  justify-content: center;
}

.join-tribe-cta {
  width: 100%;
  background: linear-gradient(135deg, var(--wood-walnut), var(--wood-deep));
  border: 1px solid var(--accent-amber);
  color: var(--text-amber);
  border-radius: 20px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 16px;
  min-height: 56px;
  font-size: 16px;
  box-shadow: 0 8px 25px rgba(0,0,0,0.4);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  cursor: pointer;
}

.join-tribe-cta:hover {
  transform: translateY(-2px);
  background: linear-gradient(135deg, var(--wood-polished), var(--wood-walnut));
  box-shadow: 0 12px 30px rgba(0,0,0,0.5);
  border-color: var(--text-amber);
}

.join-tribe-cta:active {
  transform: translateY(0);
}

.back-btn {
  background-color: var(--wood-walnut) !important;
  border: 1px solid var(--glass-border) !important;
  color: var(--text-primary) !important;
  transition: all 0.2s ease !important;
}

.back-btn:hover {
  background-color: var(--wood-polished) !important;
  border-color: var(--accent-amber) !important;
}

.icon-btn.fav-btn {
  background: rgba(13, 8, 5, 0.6) !important;
  backdrop-filter: blur(8px) !important;
  border: 1px solid rgba(255, 255, 255, 0.15) !important;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3) !important;
}

.icon-btn.fav-btn:hover {
  background: rgba(13, 8, 5, 0.8) !important;
  border-color: var(--accent-amber) !important;
}

.fav-btn svg.unfilled {
  filter: drop-shadow(0 0 4px var(--accent-glow));
}

.fav-btn svg.filled {
  filter: drop-shadow(0 0 8px var(--accent-glow));
}

/* ---------------------------------------------------------------------------
   Try Room embedding
--------------------------------------------------------------------------- */
.try-room-section {
  height: 72vh;
  min-height: 560px;
  align-items: stretch;
  justify-content: flex-start;
}

.try-room-section :deep(.try-stage) {
  padding-top: 84px;
}

.try-room-section .top-bar {
  pointer-events: none;
}

.try-room-section .top-bar .back-btn,
.try-room-section .top-bar .action-btns {
  pointer-events: auto;
}

@media (min-width: 768px) {
  .try-room-section {
    height: 100%;
    min-height: 0;
  }
  .try-room-section :deep(.try-stage) {
    padding-top: 88px;
  }
}

/* ---------------------------------------------------------------------------
   Measurements card
--------------------------------------------------------------------------- */
.measurements-card {
  margin-bottom: 32px;
  padding: 16px;
  border-radius: 18px;
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.measurements-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.measurements-card .section-title {
  margin: 0 0 4px;
}

.measurements-card-sub {
  margin: 0;
  font-size: 11px;
  color: var(--text-muted);
}

.measurements-open-btn {
  min-height: 40px;
  padding: 8px 14px;
  border-radius: 12px;
  background: rgba(217, 119, 6, 0.16);
  border: 1px solid rgba(217, 119, 6, 0.45);
  color: var(--text-amber);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  touch-action: manipulation;
}

.measurements-open-btn:hover {
  border-color: var(--accent-amber);
}

.measurements-summary {
  margin: 0;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.5;
}

.measurements-rec {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.measurements-rec-badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(22, 101, 52, 0.35);
  border: 1px solid rgba(74, 222, 128, 0.45);
  color: #BBF7D0;
  font-size: 11px;
  font-weight: 800;
}

.measurements-rec-badge.custom {
  background: rgba(180, 83, 9, 0.3);
  border-color: rgba(251, 191, 36, 0.5);
  color: #FDE68A;
}

.measurements-rec-reason {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-muted);
}

.measurements-empty-copy {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}

/* ---------------------------------------------------------------------------
   Modals (measurements + booking)
--------------------------------------------------------------------------- */
.pd-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(5, 3, 2, 0.72);
  backdrop-filter: blur(8px);
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.pd-modal {
  width: 100%;
  max-width: 560px;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  background: var(--wood-deep);
  border: 1px solid var(--glass-border);
  border-radius: 22px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--text-primary);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  -webkit-overflow-scrolling: touch;
}

.pd-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.pd-modal-eyebrow {
  display: block;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-amber);
  margin-bottom: 4px;
}

.pd-modal-title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--text-primary);
}

.pd-modal-close {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid var(--glass-border);
  background: var(--wood-walnut);
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
  flex: 0 0 auto;
}

.pd-modal-close:hover {
  border-color: var(--accent-amber);
}

.pd-modal-foot {
  display: flex;
  justify-content: flex-end;
}

.pd-modal-done {
  min-height: 44px;
  padding: 10px 20px;
  border-radius: 14px;
  border: 1px solid var(--accent-amber);
  background: rgba(217, 119, 6, 0.14);
  color: var(--text-amber);
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
  touch-action: manipulation;
}

.booking-summary {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 16px;
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
}

.booking-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.booking-row strong {
  color: var(--text-primary);
  font-weight: 700;
  text-align: right;
}

.booking-row.total {
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  align-items: baseline;
}

.booking-price {
  font-family: 'JetBrains Mono', monospace;
  font-size: 17px;
  color: var(--price-text);
}

.booking-measurements {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(217, 119, 6, 0.08);
  border: 1px solid rgba(217, 119, 6, 0.25);
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}

.booking-measurements-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-amber);
}

.booking-rec {
  color: #BBF7D0;
  font-weight: 700;
}

.booking-mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.booking-tab {
  min-height: 46px;
  border-radius: 14px;
  border: 1.5px solid var(--glass-border);
  background: var(--wood-walnut);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
}

.booking-tab.active {
  border-color: var(--accent-amber);
  background: rgba(217, 119, 6, 0.14);
  color: var(--text-amber);
  box-shadow: 0 0 14px rgba(217, 119, 6, 0.18);
}

.booking-offer-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.booking-label {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.booking-offer-input {
  width: 100%;
  min-height: 48px;
  border-radius: 14px;
  border: 2px solid var(--input-border);
  background: var(--input-bg);
  color: var(--input-text);
  padding: 10px 14px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 16px;
  font-weight: 700;
  outline: none;
}

.booking-offer-input:focus {
  border-color: var(--accent-amber);
  box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.18);
}

.booking-error {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(127, 29, 29, 0.35);
  border: 1px solid rgba(248, 113, 113, 0.4);
  color: #FCA5A5;
  font-size: 12px;
  font-weight: 600;
}

.booking-guest-note {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-muted);
}

.booking-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.booking-primary {
  min-height: 50px;
  padding: 12px 18px;
  border-radius: 14px;
  border: 1px solid rgba(74, 222, 128, 0.35);
  background: linear-gradient(135deg, #166534, #15803d);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 0 18px rgba(22, 101, 52, 0.35);
  touch-action: manipulation;
}

.booking-primary:hover {
  filter: brightness(1.08);
}

.booking-secondary {
  min-height: 50px;
  padding: 12px 18px;
  border-radius: 14px;
  border: 1px solid var(--glass-border);
  background: var(--wood-walnut);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
}

@media (min-width: 480px) {
  .booking-actions {
    flex-direction: row-reverse;
  }
  .booking-primary {
    flex: 1;
  }
}

.pd-modal-close:focus-visible,
.pd-modal-done:focus-visible,
.booking-tab:focus-visible,
.booking-offer-input:focus-visible,
.booking-primary:focus-visible,
.booking-secondary:focus-visible,
.measurements-open-btn:focus-visible {
  outline: 2px solid var(--text-amber);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .booking-primary:hover {
    filter: none;
  }
}
</style>
