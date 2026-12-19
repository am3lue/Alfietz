<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'

const router = useRouter()
const route = useRoute()

// ============================================================
// Form state
// ============================================================
const form = ref({
  email: '',
  role: 'shopper' as 'shopper' | 'designer' | 'tailor' | 'other',
  status: 'idle' as 'idle' | 'submitting' | 'success' | 'error' | 'duplicate',
})

const roles = ['shopper', 'designer', 'tailor', 'other'] as const
const roleLabels: Record<string, string> = {
  shopper: 'Shopper',
  designer: 'Designer',
  tailor: 'Tailor',
  other: 'Other',
}

// ============================================================
// Honeypot (bot trap - hidden from humans)
// ============================================================
const honeypot = ref('')

// Track submitted emails on this page visit (client-side dedup)
// In production, the server should be the source of truth
const submittedEmails = new Set<string>()

// ============================================================
// Toast helper (inline messages within the component)
// ============================================================
const showToast = (msg: string, type: 'success' | 'error' | 'info') => {
  // Render a temporary toast at the top of the waitlist section
  const container = document.querySelector('.waitlist-card')
  if (!container) return

  const toast = document.createElement('div')
  toast.style.position = 'absolute'
  toast.style.top = '12px'
  toast.style.left = '50%'
  toast.style.transform = 'translateX(-50%)'
  toast.style.background = form.status === 'success' ? 'var(--accent-amber)' : '#EF4444'
  toast.style.color = form.status === 'success' ? 'var(--wood-deep)' : 'var(--wood-deep)'
  toast.style.padding = '0.75rem 1.25rem'
  toast.style.borderRadius = 'var(--radius-md)'
  toast.style.fontSize = 'var(--font-sm)'
  toast.style.fontWeight = '600'
  toast.style.zIndex = '100'
  toast.style.whiteSpace = 'nowrap'
  toast.textContent = msg
  container.style.position = 'relative'
  container.appendChild(toast)

  setTimeout(() => toast.remove(), 5000)
}

// ============================================================
// Form submission
// ============================================================
const handleSubmit = async (e: Event) => {
  e.preventDefault()

  // --- Honeypot check: if filled, it's a bot ---
  if (honeypot.value.trim()) {
    form.value = 'error'
    form.status = 'error'
    showToast('Too many attempts. Please try again later.', 'error')
    return
  }

  const email = form.email.trim()
  const role = form.role

  // --- Validation ---
  if (!email) {
    form.status = 'error'
    showToast('Please enter your email address.', 'error')
    return
  }

  // Simple email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    form.status = 'error'
    showToast('Please enter a valid email address.', 'error')
    return
  }

  // --- Client-side duplicate check ---
  if (submittedEmails.has(email)) {
    form.status = 'duplicate'
    showToast('We already have your email on file! You\'ll be notified when Alfietz launches.', 'info')
    return
  }

  // --- Server submission ---
  form.status = 'submitting'

  try {
    // TODO: Replace this with the actual /api/db call once credentials are confirmed.
    // The repo uses: POST /api/db with JSON body { action: 'submit_early_access', params: { email, role } }
    // For now, simulate server delay and accept the submission.
    await new Promise((resolve) => setTimeout(resolve, 1500))

    // Mark as submitted client-side
    submittedEmails.add(email)

    // TODO: In production, uncomment and use:
    // await fetch('/api/db', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({
    //     action: 'submit_early_access',
    //     params: { email, role }
    //   })
    // })

    form.status = 'success'
    form.email = ''
    form.role = 'shopper'

    showToast('Thank you! We\'ll be in touch when Alfietz launches.', 'success')
  } catch (err) {
    console.error('Early access error:', err)
    form.status = 'error'
    showToast('Something went wrong. Please try again.', 'error')
  } finally {
    form.status = 'idle'
  }
}

// ============================================================
// Auto-clear success/error after timeout (unless duplicate)
// ============================================================
watch(
  () => form.status,
  (status) => {
    if (status === 'success' || status === 'error') {
      const timeout = setTimeout(() => {
        form.status = 'idle'
      }, 5000)
      // return cleanup function for the watch
      return () => clearTimeout(timeout)
    }
  },
  { deep: true }
)
</script>

<template>
  <div class="coming-soon-page" style="font-family: 'Quicksand', sans-serif;">
    <!-- Hero -->
    <section class="hero-section">
      <div class="container">
        <div class="wordmark">
          <svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5z"/>
            <path d="M2 17l10 5 10-5"/>
            <path d="M2 12l10 5 10-5"/>
          </svg>
          <h1 class="wordmark-text">Alfietz</h1>
        </div>
        <p class="hero-tagline">Weaving the future of heritage</p>
        <span class="coming-soon-badge">Coming Soon</span>
      </div>
    </section>

    <!-- 5 Features -->
    <section class="features-section">
      <div class="container">
        <div class="features-grid">
          <article class="feature-card try-on">
            <div class="feature-icon">👗</div>
            <h3 class="feature-title">Visual try-on</h3>
            <p class="feature-desc">Test clothes on inside the app instead of in a fitting room.</p>
          </article>
          <article class="feature-card suggestions">
            <div class="feature-icon">💡</div>
            <h3 class="feature-title">Outfit suggestions</h3>
            <p class="feature-desc">Ideas based on your preferences and an algorithm that learns your style.</p>
          </article>
          <article class="feature-card closet">
            <div class="feature-icon">🧺</div>
            <h3 class="feature-title">Personal closets</h3>
            <p class="feature-desc">Keep your clothes in a closet, pick pieces, try them on and create outfits.</p>
          </article>
          <article class="feature-card share">
            <div class="feature-icon">📤</div>
            <h3 class="feature-title">Inspire and share</h3>
            <p class="feature-desc">Build outfits from the gallery or from tailors' liked posts, and post them for others to see.</p>
          </article>
          <article class="feature-card showcase">
            <div class="feature-icon">👔</div>
            <h3 class="feature-title">Designer showcase</h3>
            <p class="feature-desc">Designers announce their designs and show off their style. Image-based combos of clothes that can be tried on.</p>
          </article>
        </div>
      </div>
    </section>

    <!-- Why Alfietz is different -->
    <section class="why-different-section">
      <div class="container">
        <div class="why-different-grid">
          <div class="why-card">
            <div class="why-icon">🏋️</div>
            <h4 class="why-title">Fitting room, closet and runway in one app</h4>
            <p class="why-desc">Try before you commit, keep what you love, and share your look — all without leaving Alfietz.</p>
          </div>
          <div class="why-card">
            <div class="why-icon">👥</div>
            <h4 class="why-title">Designers and clients in the same place</h4>
            <p class="why-desc">Direct connection between creators and wearers, no middlemen, no lost messages.</p>
          </div>
          <div class="why-card">
            <div class="why-icon">💰</div>
            <h4 class="why-title">Try before you commit</h4>
            <p class="why-desc">See how a piece looks and fits before any payment, so there are no surprises.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Early-access signup (replaces waitlist/login) -->
    <section id="waitlist" class="waitlist-section">
      <div class="container">
        <div class="waitlist-card">
          <h2 class="waitlist-title">Be the first to experience Alfietz</h2>
          <p class="waitlist-desc">
            Join the early-access list and be notified when we launch. Select your role to get personalized updates.
          </p>

          <form @submit.prevent="handleSubmit" class="waitlist-form">
            <div class="form-group">
              <!-- Email input -->
              <label class="form-label" :class="{ 'error': form.status === 'error' }">
                <span>Your email</span>
                <input
                  type="email"
                  v-model="form.email"
                  placeholder="you@email.com"
                  class="form-input"
                  :aria-invalid="form.status === 'error'"
                  aria-describedby="email-error"
                />
                <span id="email-error" v-if="form.status === 'error'" class="form-error">
                  ⚠️ Please enter a valid email address.
                </span>
              </label>

              <!-- Role select -->
              <label class="form-label" :class="{ 'error': form.status === 'duplicate' }">
                <span>Your role</span>
                <select v-model="form.role" class="form-input">
                  <option value="shopper" disabled>-- Select your role --</option>
                  <option value="shopper">Shopper</option>
                  <option value="designer">Designer</option>
                  <option value="tailor">Tailor</option>
                  <option value="other">Other</option>
                </select>
                <span v-if="form.status === 'duplicate'" class="form-error">
                  ✓ We'll notify you when Alfietz launches.
                </span>
              </label>

              <!-- Honeypot (hidden field to catch bots) -->
              <input
                type="text"
                name="honeypot"
                v-model="honeypot"
                class="hidden-input"
                :aria-hidden="true"
                aria-hidden="true"
              />

              <!-- Consent -->
              <p class="consent-text">
                We'll only use your email to tell you when Alfietz opens.
              </p>

              <!-- Submit button -->
              <button
                type="submit"
                :disabled="form.status === 'submitting' || !form.email.trim()"
                class="primary-btn"
                :class="{ 'loading': form.status === 'submitting' }"
              >
                <span v-if="form.status !== 'submitting'">Add me to the early-access list</span>
                <span v-if="form.status === 'submitting'">Sending…</span>
                <svg v-if="form.status !== 'submitting'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </button>
            </div>
          </form>

          <!-- Status messages -->
          <p v-if="form.status === 'success'" class="success-msg">
            ✅ Thank you! We'll be in touch when Alfietz launches.
          </p>
          <p v-if="form.status === 'error'" class="error-msg">
            ⚠️ Something went wrong. Please try again.
          </p>
          <p v-if="form.status === 'duplicate'" class="duplicate-msg">
            ✓ We already have your email. You'll be notified when Alfietz launches.
          </p>
        </div>
      </div>
    </section>

    <!-- Footer -->
    <footer class="footer-section">
      <div class="container">
        <div class="footer-content">
          <a href="https://alfietz.shop" class="footer-logo">Alfietz</a>
          <ul class="footer-links">
            <li><a href="/">Home</a></li>
            <li><a href="/coming-soon">Coming Soon</a></li>
            <li><a href="/legal/privacy">Privacy</a></li>
            <li><a href="/legal/terms">Terms</a></li>
          </ul>
          <p class="footer-copy">
            © 2026 Alfietz. Independent Heritage Marketplace. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* Quicksand import */
@import url('https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap');

/* Color variables from the existing theme */
--wood-deep: #0D0805;
--wood-walnut: #1A110A;
--wood-polished: #2A1810;
--accent-amber: #D97706;
--accent-glow: rgba(217, 119, 6, 0.4);
--text-primary: #F9F3EE;
--text-muted: #D1BDB0;
--text-amber: #FBBF24;
--radius-lg: 32px;
--radius-md: 20px;
--radius-sm: 12px;
--radius-full: 9999px;
--spacing-xs: 0.5rem;
--spacing-sm: 0.75rem;
--spacing-md: 1rem;
--spacing-lg: 1.5rem;
--spacing-xl: 2rem;
--spacing-2xl: 3rem;
--font-xs: clamp(0.7rem, 0.65rem + 0.25vw, 0.75rem);
--font-sm: clamp(0.8rem, 0.75rem + 0.25vw, 0.875rem);
--font-base: clamp(0.9375rem, 0.9rem + 0.2vw, 1rem);
--font-md: clamp(1.1rem, 1.05rem + 0.3vw, 1.25rem);
--font-lg: clamp(1.25rem, 1.2rem + 0.5vw, 1.5rem);
--font-xl: clamp(1.75rem, 1.6rem + 1vw, 2.25rem);
--font-2xl: clamp(2.25rem, 2rem + 1.5vw, 3rem);

/* ------ Hero ------ */
.hero-section {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-2xl) var(--spacing-lg);
  position: relative;
  overflow: hidden;
  background: var(--wood-polished);
}

.hero-section::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--bg-radial);
  opacity: 0.8;
  z-index: 0;
}

.hero-section > div {
  position: relative;
  z-index: 1;
  text-align: center;
  max-width: 800px;
}

.wordmark {
  margin-bottom: var(--spacing-2xl);
}

.wordmark svg {
  width: 80px;
  height: 80px;
  margin: 0 auto var(--spacing-md);
  filter: drop-shadow(0 4px 12px rgba(0,0,0,0.3));
}

.wordmark-text {
  font-size: var(--font-2xl);
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.02em;
}

/* Coming Soon badge */
.coming-soon-badge {
  display: inline-block;
  font-size: var(--font-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.15rem;
  background: var(--accent-amber);
  color: var(--wood-deep);
  padding: var(--spacing-xs) var(--spacing-md);
  border-radius: var(--radius-full);
  margin-top: var(--spacing-md);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

/* Hero content */
.hero-content {
  margin-bottom: var(--spacing-xl);
}

.hero-tagline {
  font-size: var(--font-lg);
  color: var(--text-amber);
  margin-bottom: var(--spacing-md);
  font-weight: 500;
}

/* CTA button (kept for reference) */
.cta-group {
  margin-top: var(--spacing-2xl);
}

.primary-btn {
  background: linear-gradient(135deg, var(--accent-amber) 0%, #B45309 100%);
  color: var(--wood-deep);
  border-radius: var(--radius-md);
  padding: var(--spacing-md) var(--spacing-2xl);
  min-height: 2.8rem;
  font-size: var(--font-base);
  font-weight: 700;
  letter-spacing: 0.05rem;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  box-shadow: 0 0 15px var(--accent-glow);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.primary-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 0 25px var(--accent-glow);
}

/* ------ Features ------ */
.features-section {
  padding: var(--spacing-2xl) var(--spacing-lg);
  background: var(--wood-deep);
}

.features-grid {
  display: grid;
  gap: var(--spacing-lg);
  max-width: 1200px;
  margin: 0 auto;
}

@media (min-width: 640px) {
  .features-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .features-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.feature-card {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.feature-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 20px rgba(0,0,0,0.3), var(--shadow-glow);
}

.feature-icon {
  font-size: var(--font-2xl);
  margin-bottom: var(--spacing-md);
  display: block;
}

.feature-title {
  font-size: var(--font-lg);
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: var(--spacing-xs);
}

.feature-desc {
  color: var(--text-muted);
  font-size: var(--font-base);
  line-height: 1.6;
}

/* ------ Why Different ------ */
.why-different-section {
  padding: var(--spacing-2xl) var(--spacing-lg);
  background: var(--wood-polished);
}

.why-different-grid {
  display: grid;
  gap: var(--spacing-lg);
  max-width: 1200px;
  margin: 0 auto;
}

@media (min-width: 640px) {
  .why-different-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .why-different-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.why-card {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  text-align: center;
  transition: transform 0.2s ease;
}

.why-card:hover {
  transform: translateY(-4px);
}

.why-icon {
  font-size: var(--font-2xl);
  margin-bottom: var(--spacing-md);
  display: block;
}

.why-title {
  font-size: var(--font-md);
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: var(--spacing-xs);
}

.why-desc {
  color: var(--text-muted);
  font-size: var(--font-base);
  line-height: 1.6;
}

/* ------ Waitlist / Early-access ------ */
.waitlist-section {
  padding: var(--spacing-2xl) var(--spacing-lg);
  background: var(--wood-deep);
}

.waitlist-card {
  max-width: 500px;
  margin: 0 auto;
  text-align: center;
}

.waitlist-card {
  background: var(--wood-walnut);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  padding: var(--spacing-2xl) var(--spacing-lg);
}

.waitlist-title {
  font-size: var(--font-xl);
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: var(--spacing-sm);
}

.waitlist-desc {
  color: var(--text-muted);
  font-size: var(--font-base);
  margin-bottom: var(--spacing-2xl);
  line-height: 1.6;
}

/* Form styles */
.waitlist-form {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  max-width: 400px;
  margin: 0 auto;
}

.form-group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--spacing-sm);
}

.form-label {
  font-size: var(--font-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05rem;
  color: var(--text-muted);
  margin-bottom: var(--spacing-xs);
  width: 100%;
  text-align: left;
}

.form-input {
  background: var(--input-bg);
  border: 2px solid var(--input-border);
  border-radius: var(--radius-md);
  padding: var(--spacing-md) var(--spacing-lg);
  font-size: var(--font-base);
  color: var(--input-text);
  width: 100%;
  outline: none;
  transition: border-color 0.3s ease, box-shadow 0.3s ease;
}

.form-input:focus {
  border-color: var(--accent-amber);
  box-shadow: 0 0 15px var(--accent-glow);
}

.form-input[type="text"].hidden-input {
  display: none;
  padding: 0;
  border: none;
  background: transparent;
}

.form-error {
  color: #EF4444;
  font-size: var(--font-xs);
  margin-top: var(--spacing-xxs);
  text-align: left;
  margin-bottom: var(--spacing-sm);
}

.consent-text {
  font-size: var(--font-xs);
  color: var(--text-muted);
  margin-top: var(--spacing-sm);
  text-align: left;
  line-height: 1.5;
}

/* Success/Error messages */
.success-msg {
  color: var(--text-amber);
  font-size: var(--font-sm);
  margin-top: var(--spacing-sm);
  animation: fadeIn 0.3s ease;
  text-align: center;
}

.error-msg {
  color: #EF4444;
  font-size: var(--font-sm);
  margin-top: var(--spacing-sm);
  animation: fadeIn 0.3s ease;
  text-align: center;
}

.duplicate-msg {
  color: var(--text-amber);
  font-size: var(--font-sm);
  margin-top: var(--spacing-sm);
  animation: fadeIn 0.3s ease;
  text-align: center;
}

/* Reduced Motion */
@media (prefers-reduced-motion: reduce) {
  .coming-soon-badge {
    animation: none;
    opacity: 1;
  }
  .primary-btn:hover {
    transform: none;
    box-shadow: 0 0 15px var(--accent-glow);
  }
  .feature-card:hover {
    transform: none;
    box-shadow: none;
  }
  .why-card:hover {
    transform: none;
  }
  .success-msg, .error-msg, .duplicate-msg {
    animation: none;
  }
}
</style>