<template>
  <div class="studio-completeness">
    <div class="completeness-header flex items-center justify-between mb-3">
      <h3 class="text-white font-serif text-lg">Studio Completeness</h3>
      <span class="completeness-score text-alfie-accent font-bold text-xl">
        {{ completeness }}%
      </span>
    </div>

    <div class="completeness-bar w-full bg-white/5 h-2 rounded-full overflow-hidden mb-4">
      <div
        class="completeness-fill h-full bg-alfie-accent transition-all duration-500"
        :style="{ width: completeness + '%' }"
      ></div>
    </div>

    <div class="completeness-checks space-y-2 text-xs">
      <div
        v-for="check in checks"
        :key="check.name"
        class="flex items-center justify-between text-gray-400"
      >
        <span class="flex items-center gap-2">
          <i
            class="fas"
            :class="check.met ? 'fa-check-circle text-alfie-accent' : 'fa-circle text-gray-600'"
          ></i>
          {{ check.name }}
        </span>
        <span v-if="check.met" class="text-alfie-accent text-[10px] uppercase">Done</span>
      </div>
    </div>

    <div v-if="!isStudio && userType !== 'supplier'" class="mt-4">
      <button
        @click="$emit('claim-studio')"
        class="w-full py-2 bg-alfie-accent text-alfie-dark rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-yellow-400 transition shadow-lg flex items-center justify-center gap-2"
      >
        <i class="fas fa-star"></i> Claim Your Studio
      </button>
    </div>

    <div v-if="isStudio && projectCount === 0" class="mt-3">
      <button
        @click="$emit('add-project')"
        class="w-full py-2 bg-white/5 border border-white/10 rounded-lg text-xs font-bold text-white uppercase tracking-widest hover:bg-white/10 transition flex items-center justify-center gap-2"
      >
        <i class="fas fa-plus"></i> Add First Project
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  completeness: {
    type: Number,
    default: 0,
  },
  checks: {
    type: Array,
    default: () => [],
  },
  isStudio: {
    type: Boolean,
    default: false,
  },
  projectCount: {
    type: Number,
    default: 0,
  },
  userType: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['claim-studio', 'add-project'])
</script>

<style scoped>
.studio-completeness {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 1.5rem;
}

.completeness-header {
  margin-bottom: 1rem;
}

.completeness-score {
  font-variant-numeric: tabular-nums;
}

.completeness-bar {
  height: 8px;
}

.completeness-fill {
  transition: width 0.5s ease-out;
}

.completeness-checks {
  max-height: 200px;
  overflow-y: auto;
}
</style>
