import './styles/main.css'

const FEATURES = {
  tryon: {
    tab: 'Try-on',
    caption: 'Swap pieces on the stage and see the whole outfit come together.',
  },
  suggestions: {
    tab: 'For you',
    caption: 'Outfit ideas that follow your taste.',
  },
  closet: {
    tab: 'Closet',
    caption: 'Pick pieces from your own closet and build an outfit.',
  },
  share: {
    tab: 'Gallery',
    caption: 'Find a look you love, build it, and post yours for others.',
  },
  designers: {
    tab: 'Designers',
    caption: 'Designers show their style as combos you can try on.',
  },
}

/* ---------- Feature tabs / phone preview ---------- */
const tabs = [...document.querySelectorAll('.feature-tab')]
const screens = [...document.querySelectorAll('[data-screen]')]
const navItems = [...document.querySelectorAll('.phone-nav-item')]
const phonePanel = document.getElementById('feature-panel')
const tabLabel = document.querySelector('[data-tab-label]')
const caption = document.querySelector('[data-caption]')

function activateFeature(id, focusTab = false) {
  const feature = FEATURES[id]
  if (!feature) return

  tabs.forEach((tab) => {
    const selected = tab.dataset.feature === id
    tab.setAttribute('aria-selected', String(selected))
    tab.tabIndex = selected ? 0 : -1
    if (selected && focusTab) tab.focus()
  })

  screens.forEach((screen) => {
    screen.hidden = screen.dataset.screen !== id
  })

  navItems.forEach((item) => {
    item.classList.toggle('is-active', item.dataset.nav === id)
  })

  phonePanel?.setAttribute('aria-labelledby', `tab-${id}`)
  if (tabLabel) tabLabel.textContent = feature.tab
  if (caption) caption.textContent = feature.caption
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateFeature(tab.dataset.feature))

  tab.addEventListener('keydown', (event) => {
    const last = tabs.length - 1
    let next = index

    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else return

    event.preventDefault()
    activateFeature(tabs[next].dataset.feature, true)
  })
})

/* ---------- Try-on demo ---------- */
const tryOnButtons = [...document.querySelectorAll('[data-tryon-piece]')]
const tryOnGarment = document.querySelector('[data-tryon-garment]')
const tryOnUse = tryOnGarment?.querySelector('use')
const tryOnLabel = document.querySelector('[data-tryon-label]')

tryOnButtons.forEach((button) => {
  button.addEventListener('click', () => {
    tryOnButtons.forEach((other) => {
      const selected = other === button
      other.classList.toggle('is-selected', selected)
      other.setAttribute('aria-pressed', String(selected))
    })

    const { kind, tone, label } = button.dataset
    if (tryOnUse) {
      tryOnUse.setAttribute('href', `#shape-${kind}`)
      tryOnUse.setAttribute('fill', `url(#tone-${tone})`)
    }
    if (tryOnLabel) tryOnLabel.textContent = label || ''
    if (tryOnGarment) {
      tryOnGarment.classList.remove('is-popping')
      void tryOnGarment.getBoundingClientRect()
      tryOnGarment.classList.add('is-popping')
    }
  })
})

/* ---------- Closet demo ---------- */
const closetPieces = [...document.querySelectorAll('[data-closet-piece]')]
const outfitStrip = document.querySelector('[data-outfit-strip]')
const SVG_NS = 'http://www.w3.org/2000/svg'

function renderOutfitStrip() {
  if (!outfitStrip) return
  outfitStrip.replaceChildren()

  closetPieces
    .filter((piece) => piece.classList.contains('is-selected'))
    .slice(0, 3)
    .forEach((piece) => {
      const svg = document.createElementNS(SVG_NS, 'svg')
      svg.setAttribute('viewBox', '-112 -120 224 260')
      svg.setAttribute('class', 'garment')
      svg.setAttribute('aria-hidden', 'true')

      const use = document.createElementNS(SVG_NS, 'use')
      use.setAttribute('href', `#shape-${piece.dataset.kind}`)
      use.setAttribute('fill', `url(#tone-${piece.dataset.tone})`)

      svg.appendChild(use)
      outfitStrip.appendChild(svg)
    })
}

closetPieces.forEach((piece) => {
  piece.addEventListener('click', () => {
    const selected = !piece.classList.contains('is-selected')
    piece.classList.toggle('is-selected', selected)
    piece.setAttribute('aria-pressed', String(selected))
    renderOutfitStrip()
  })
})

renderOutfitStrip()

/* ---------- Gallery likes ---------- */
document.querySelectorAll('.heart-btn').forEach((button) => {
  button.addEventListener('click', () => {
    const pressed = button.getAttribute('aria-pressed') === 'true'
    button.setAttribute('aria-pressed', String(!pressed))
  })
})

/* ---------- Reveal on scroll ---------- */
if ('IntersectionObserver' in window) {
  document.querySelectorAll('.reveal').forEach((element) => {
    if (element.getBoundingClientRect().top < window.innerHeight * 0.92) return

    element.dataset.reveal = 'wait'
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          delete element.dataset.reveal
          observer.disconnect()
        }
      },
      { threshold: 0.12 },
    )
    observer.observe(element)
  })
}

/* ---------- Signup form ---------- */
const form = document.getElementById('signup-form')
const emailInput = document.getElementById('signup-email')
const statusEl = document.getElementById('signup-status')
const submitBtn = document.getElementById('signup-btn')
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

let submitting = false
let done = false

function setStatus(message, kind = '') {
  statusEl.replaceChildren()
  const p = document.createElement('p')
  if (kind) p.className = kind
  p.textContent = message
  statusEl.appendChild(p)
}

function setSubmitting(busy) {
  submitting = busy
  submitBtn.disabled = busy
  submitBtn.textContent = busy ? 'Signing up…' : 'Join the list'
}

function finishSuccess() {
  done = true
  submitting = false
  submitBtn.disabled = true
  submitBtn.textContent = 'Joined!'
  emailInput.removeAttribute('aria-invalid')
  emailInput.disabled = true
  form.querySelectorAll('input[name="role"]').forEach((radio) => {
    radio.disabled = true
  })
  setStatus("Asante sana! Thank you. We'll email you when Alfietz opens.", 'success')
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (submitting || done) return

  const email = emailInput.value.trim()
  const role = form.querySelector('input[name="role"]:checked')?.value || ''
  const website = form.querySelector('input[name="website"]')?.value || ''

  if (!EMAIL.test(email)) {
    emailInput.setAttribute('aria-invalid', 'true')
    setStatus('Please enter a valid email address.', 'error')
    emailInput.focus()
    return
  }

  emailInput.removeAttribute('aria-invalid')
  setStatus('')
  setSubmitting(true)

  try {
    const res = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role, website }),
    })

    const data = await res.json().catch(() => ({}))

    if (res.ok && data.status === 'success') {
      finishSuccess()
      return
    }

    if (res.status === 409 || data.status === 'duplicate') {
      setStatus("You're already on the list. We'll be in touch.", 'duplicate')
      setSubmitting(false)
      return
    }

    if (res.status === 429) {
      setStatus('Too many attempts. Please try again later.', 'error')
      setSubmitting(false)
      return
    }

    setStatus(data.error || 'Something went wrong. Please try again.', 'error')
    setSubmitting(false)
  } catch (error) {
    console.error('Early access error:', error)
    setStatus("We couldn't reach the server. Please check your connection and try again.", 'error')
    setSubmitting(false)
  }
})
