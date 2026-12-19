<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'

const router = useRouter()
const route = useRoute()

// ============================================================
// Form state
// ============================================================
const form = ref({
  email: '',
  role: 'shopper',
  status: 'idle',
})

// Role options
const roles = ['shopper', 'designer', 'tailor', 'other']

const roleLabels = {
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
const submittedEmails = new Set<string>()

// ============================================================
// Bypass cookie support
// ============================================================
const bypassKey = import.meta.env.COMING_SOON_BYPASS_KEY || ''
const bypassCookie = ref('')

// Check for bypass cookie on page load
onMounted(() => {
  const cookies = document.cookie.split(';')
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=')
    if (name === 'coming_soon_bypass' && value === bypassKey) {
      bypassCookie.value = value
    }
  }
})
</script>