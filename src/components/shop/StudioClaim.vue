<template>
  <div class="studio-claim">
    <div class="studio-claim-card bg-white/5 border border-white/10 rounded-2xl p-8 md:p-12 max-w-2xl mx-auto">
      <div class="text-center mb-8">
        <div class="text-5xl text-alfie-accent mb-4">🏛️</div>
        <h1 class="text-3xl font-serif text-white mb-2">Claim Your Studio</h1>
        <p class="text-gray-400 text-sm">
          Transition from buyer to designer. Build a portfolio that carries your name.
        </p>
      </div>

      <div class="space-y-6">
        <div class="bg-alfie-card p-6 rounded-xl border border-white/5">
          <h3 class="text-white font-serif text-xl mb-4">What you get</h3>
          <ul class="space-y-3 text-sm text-gray-300">
            <li class="flex items-start gap-3">
              <i class="fas fa-check text-alfie-accent mt-0.5"></i>
              <span>Your own Studio page at <span class="font-mono text-alfie-accent">alfietz.shop/@yourname</span></span>
            </li>
            <li class="flex items-start gap-3">
              <i class="fas fa-check text-alfie-accent mt-0.5"></i>
              <span>Multi-project portfolio with case studies</span>
            </li>
            <li class="flex items-start gap-3">
              <i class="fas fa-check text-alfie-accent mt-0.5"></i>
              <span>Services list and contact links</span>
            </li>
            <li class="flex items-start gap-3">
              <i class="fas fa-check text-alfie-accent mt-0.5"></i>
              <span>Verified badge and trust signals</span>
            </li>
            <li class="flex items-start gap-3">
              <i class="fas fa-check text-alfie-accent mt-0.5"></i>
              <span>Client messages and orders dashboard</span>
            </li>
          </ul>
        </div>

        <div class="pt-6 border-t border-white/10">
          <button
            @click="claimStudio"
            :disabled="claiming"
            class="w-full py-4 bg-alfie-accent text-alfie-dark rounded-xl font-bold text-lg uppercase tracking-widest hover:bg-yellow-400 transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <i v-if="claiming" class="fas fa-circle-notch fa-spin"></i>
            <i v-else class="fas fa-star"></i>
            <span>{{ claiming ? 'Claiming...' : 'Claim My Studio' }}</span>
          </button>
        </div>
      </div>

      <div v-if="claimed" class="mt-6 p-4 bg-green-500/10 border border-green-500/30 rounded-xl text-green-400 text-sm">
        <i class="fas fa-check-circle mr-2"></i>
        Your Studio is live! Visit it at <span class="font-mono underline">/ @{{ username }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { db } from '../../db/client'

const props = defineProps({
  username: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['claimed'])

const claiming = ref(false)
const claimed = ref(false)

const claimStudio = async () => {
  claiming.value = true
  try {
    await db.runAction('claim_studio', {})
    claimed.value = true
    emit('claimed')
  } catch (e) {
    console.error('Failed to claim studio:', e)
    alert('Failed to claim your studio. Please try again.')
  } finally {
    claiming.value = false
  }
}
</script>

<style scoped>
.studio-claim-card {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0%, rgba(212, 175, 55, 0.05) 100%);
}
</style>
