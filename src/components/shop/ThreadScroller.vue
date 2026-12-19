<script setup>
/**
 * ThreadScroller.vue
 * "Designs like yours" horizontal scroller powered by get_similar_products.
 *
 * Props:
 *  - productId: current product (optional; omit on Home for a personalised/trending feed)
 *  - limit: number of designs to fetch
 *  - categoryId: optional category seed
 *  - favoriteItems: liked products for heart state
 */
import { ref, computed, watch } from 'vue'
import ProductCard from './ProductCard.vue'
import { db } from '../../db/client'
import { encodeId } from '../../utils/id'

const props = defineProps({
  productId: {
    type: [String, Number],
    default: null
  },
  limit: {
    type: Number,
    default: 12
  },
  categoryId: {
    type: [String, Number],
    default: null
  },
  title: {
    type: String,
    default: 'Following the thread'
  },
  subtitle: {
    type: String,
    default: ''
  },
  favoriteItems: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['toggle-like'])

const products = ref([])
const loading = ref(true)
const error = ref(false)
const meta = ref({ personalized: false })
const trackEl = ref(null)

const subtitleText = computed(() => {
  if (props.subtitle) return props.subtitle
  if (loading.value) return 'Weaving recommendations from the tribe...'
  if (meta.value.personalized) return 'Picked from the designs you like and view.'
  return 'Trending designs loved by the tribe.'
})

const getViewedProductIds = () => {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem('alfie_app_recently_viewed')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    const list = Array.isArray(parsed) ? parsed : parsed?._data || []
    return list
      .slice(0, 20)
      .map((item) => (item && typeof item === 'object' ? item.id : item))
      .filter((id) => id != null)
  } catch {
    return []
  }
}

const applyLikes = () => {
  const likedIds = new Set((props.favoriteItems || []).map((f) => String(f.id)))
  products.value = products.value.map((p) => {
    const liked = likedIds.size ? likedIds.has(String(p.id)) : Boolean(p.liked)
    return p.liked === liked ? p : { ...p, liked }
  })
}

const load = async () => {
  loading.value = true
  error.value = false
  try {
    const params = {
      limit: props.limit,
      viewedProductIds: getViewedProductIds()
    }
    if (props.productId != null && props.productId !== '') params.productId = props.productId
    if (props.categoryId != null && props.categoryId !== '') params.categoryId = props.categoryId

    const res = await db.runAction('get_similar_products', params)
    const list = Array.isArray(res?.products)
      ? res.products
      : Array.isArray(res?.rows)
        ? res.rows
        : []
    const likedIds = new Set((props.favoriteItems || []).map((f) => String(f.id)))
    products.value = list.map((p) => ({
      ...p,
      liked: likedIds.size ? likedIds.has(String(p.id)) : Boolean(p.liked)
    }))
    meta.value = res?.meta || { personalized: false }
    if (trackEl.value) trackEl.value.scrollLeft = 0
  } catch (e) {
    console.warn('[Thread] Could not load designs:', e)
    products.value = []
    error.value = true
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.productId, props.limit, props.categoryId],
  load,
  { immediate: true }
)

watch(
  () => props.favoriteItems,
  applyLikes,
  { deep: true }
)

const onToggleLike = (product) => {
  emit('toggle-like', product)
}

const scrollBy = (direction) => {
  if (!trackEl.value) return
  trackEl.value.scrollBy({
    left: direction * Math.max(trackEl.value.clientWidth * 0.8, 220),
    behavior: 'smooth'
  })
}
</script>

<template>
  <section class="thread-scroller" aria-label="Designs like this">
    <header class="thread-header">
      <div class="thread-heading">
        <span class="thread-eyebrow">
          <span class="thread-dot"></span>
          THE THREAD
        </span>
        <h2 class="thread-title">{{ title }}</h2>
        <p class="thread-subtitle">{{ subtitleText }}</p>
      </div>
      <div v-if="!loading && products.length > 0" class="thread-nav">
        <button type="button" class="thread-nav-btn" aria-label="Scroll left" @click="scrollBy(-1)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <button type="button" class="thread-nav-btn" aria-label="Scroll right" @click="scrollBy(1)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
    </header>

    <!-- Loading skeletons -->
    <div v-if="loading" class="thread-track thread-track-loading" aria-busy="true" aria-label="Loading similar designs">
      <div v-for="n in 4" :key="n" class="thread-skeleton">
        <div class="thread-skeleton-img shimmer"></div>
        <div class="thread-skeleton-line shimmer"></div>
        <div class="thread-skeleton-line short shimmer"></div>
      </div>
    </div>

    <!-- Scroller -->
    <div v-else-if="products.length > 0" ref="trackEl" class="thread-track">
      <router-link
        v-for="item in products"
        :key="item.id"
        :to="{ name: 'product-details', params: { id: encodeId(item.id) } }"
        class="thread-card-link"
      >
        <ProductCard
          :product="item"
          loading="lazy"
          @toggle-like="onToggleLike"
        />
      </router-link>
    </div>

    <!-- Empty placeholder -->
    <div v-else class="thread-empty">
      <div class="thread-empty-icon">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 6c4 0 4 6 8 6s4-6 8-6"/>
          <path d="M4 12c4 0 4 6 8 6s4-6 8-6"/>
          <path d="M4 18c4 0 4-6 8-6s4 6 8 6"/>
        </svg>
      </div>
      <div class="thread-empty-copy">
        <h3>{{ error ? 'The thread is taking a pause' : 'No similar designs yet' }}</h3>
        <p>{{ error ? 'We could not load recommendations right now. Check your connection and try again.' : 'This piece is one of a kind so far. New designs with shared style will appear here as the tribe creates them.' }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.thread-scroller {
  margin-top: 40px;
  padding-top: 28px;
  border-top: 1px solid var(--glass-border);
}

.thread-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
}

.thread-heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.thread-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.5px;
  color: var(--accent-amber);
  text-transform: uppercase;
}

.thread-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent-amber);
  box-shadow: 0 0 10px var(--accent-glow);
}

.thread-title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.2px;
  color: var(--text-primary);
  line-height: 1.2;
}

.thread-subtitle {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.4;
}

.thread-nav {
  display: none;
  gap: 8px;
  flex-shrink: 0;
}

@media (min-width: 768px) {
  .thread-nav {
    display: flex;
  }
}

.thread-nav-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--glass-border);
  background: var(--wood-walnut);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.thread-nav-btn:hover {
  border-color: var(--accent-amber);
  color: var(--accent-amber);
  box-shadow: 0 0 12px var(--accent-glow);
}

.thread-track {
  display: flex;
  gap: 16px;
  overflow-x: auto;
  padding: 4px 4px 20px 4px;
  margin: 0 -4px;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: var(--accent-amber) var(--wood-deep);
}

.thread-track::-webkit-scrollbar {
  height: 6px;
}

.thread-track::-webkit-scrollbar-track {
  background: var(--wood-deep);
  border-radius: 4px;
}

.thread-track::-webkit-scrollbar-thumb {
  background-color: var(--accent-amber);
  border-radius: 4px;
}

/* 2 cards on mobile */
.thread-card-link {
  flex: 0 0 calc(50% - 8px);
  min-width: 0;
  display: block;
  scroll-snap-align: start;
  text-decoration: none;
  color: inherit;
  border-radius: 20px;
}

.thread-card-link:focus-visible {
  outline: 2px solid var(--accent-amber);
  outline-offset: 3px;
}

/* 4 cards on tablet */
@media (min-width: 768px) {
  .thread-title {
    font-size: 22px;
  }
  .thread-card-link {
    flex-basis: calc(25% - 12px);
  }
}

/* 5 cards on desktop */
@media (min-width: 1100px) {
  .thread-card-link {
    flex-basis: calc(20% - 12.8px);
  }
}

/* 6 cards on wide desktop */
@media (min-width: 1360px) {
  .thread-card-link {
    flex-basis: calc(16.666% - 13.34px);
  }
}

.thread-card-link :deep(.product-card) {
  height: 100%;
  border-radius: 20px;
}

.thread-card-link :deep(.product-name) {
  font-size: 13px;
  -webkit-line-clamp: 2;
}

.thread-skeleton {
  flex: 0 0 calc(50% - 8px);
  min-width: 0;
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: 20px;
  overflow: hidden;
  scroll-snap-align: start;
}

@media (min-width: 768px) {
  .thread-skeleton {
    flex-basis: calc(25% - 12px);
  }
}

@media (min-width: 1100px) {
  .thread-skeleton {
    flex-basis: calc(20% - 12.8px);
  }
}

.thread-skeleton-img {
  width: 100%;
  aspect-ratio: 1 / 1;
  background: var(--wood-deep);
}

.thread-skeleton-line {
  height: 12px;
  margin: 14px 12px 0;
  border-radius: 6px;
  background: var(--wood-deep);
}

.thread-skeleton-line.short {
  width: 45%;
  margin-bottom: 16px;
}

.shimmer {
  position: relative;
  overflow: hidden;
}

.shimmer::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(212, 175, 55, 0.08), transparent);
  transform: translateX(-100%);
  animation: thread-shimmer 1.5s infinite;
}

@keyframes thread-shimmer {
  100% { transform: translateX(100%); }
}

.thread-empty {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 24px;
  border-radius: 20px;
  border: 1px dashed var(--glass-border);
  background: var(--wood-walnut);
}

.thread-empty-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--accent-amber);
  background: rgba(217, 164, 4, 0.08);
  border: 1px solid rgba(217, 164, 4, 0.2);
}

.thread-empty-copy h3 {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 800;
  color: var(--text-primary);
}

.thread-empty-copy p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-muted);
}
</style>
