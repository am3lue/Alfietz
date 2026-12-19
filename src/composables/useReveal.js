/**
 * useReveal - Scroll-reveal using IntersectionObserver
 * Observes elements and adds a class when they enter the viewport
 */

import { ref, computed, onMounted, onUnmounted } from 'vue'

const isVisible = ref(false)

const useReveal = (options = {}) => {
  const elementRef = ref(null)

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        isVisible.value = true
        observer.disconnect()
      }
    },
    {
      root: options.root || null,
      rootMargin: options.rootMargin || '0px',
      threshold: 0.1,
    }
  )

  onMounted(() => {
    if (elementRef.value) {
      observer.observe(elementRef.value)
    }
  })

  onUnmounted(() => {
    observer.disconnect()
  })

  return { elementRef, isVisible }
}

export { useReveal, isVisible }