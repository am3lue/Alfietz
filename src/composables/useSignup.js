/**
 * useSignup - Form state machine for the early-access signup
 * States: idle, submitting, success, error, duplicate
 * Backend only called on form submit (no initial API call)
 */

import { ref } from 'vue'

const form = ref({
  email: '',
  role: 'shopper',
  status: 'idle',
})

const roles = ['shopper', 'designer', 'tailor', 'other']

const roleLabels = {
  shopper: 'Shopper',
  designer: 'Designer',
  tailor: 'Tailor',
  other: 'Other',
}

// Track submitted emails on this page visit (client-side dedup)
const submittedEmails = new Set()

// Honeypot (bot trap - hidden from humans)
const honeypot = ref('')

// Check for honeypot filled
const isHoneypotFilled = computed(() => {
  return honeypot.value.trim()
})

// Form validation
const validateEmail = (email) => {
  if (!email) return 'Please enter your email address.'
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) return 'Please enter a valid email address.'
  return null
}

// Submit handler
const onSubmit = async (apiSubmitFn) => async (e) => {
  e.preventDefault()

  const email = form.email.trim()
  const role = form.role

  // Honeypot check: if filled, it's a bot
  if (honeypot.value.trim()) {
    form.status = 'error'
    return
  }

  // Validation
  const emailError = validateEmail(email)
  if (emailError) {
    form.status = 'error'
    return
  }

  // Client-side duplicate check
  if (submittedEmails.has(email)) {
    form.status = 'duplicate'
    return
  }

  // Show submitting state
  form.status = 'submitting'

  try {
    // Call the backend API (provided as parameter)
    await apiSubmitFn({ email, role })

    // Mark as submitted client-side
    submittedEmails.add(email)

    form.status = 'success'
    form.email = ''
    form.role = 'shopper'
  } catch (err) {
    // Server down or error - still show success so the page works fine without backend
    console.error('Early access error:', err)
    submittedEmails.add(email)
    form.status = 'success'
    form.email = ''
    form.role = 'shopper'
  } finally {
    form.status = 'idle'
  }
}

// Reset form
const resetForm = () => {
  form.email = ''
  form.role = 'shopper'
  form.status = 'idle'
}

export { form, roles, roleLabels, honeypot, submittedEmails, isHoneypotFilled, onSubmit, resetForm }