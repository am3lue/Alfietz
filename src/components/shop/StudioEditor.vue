<template>
  <div class="studio-editor">
    <div class="studio-editor-header mb-8">
      <nav class="flex items-center gap-2 text-[10px] uppercase tracking-widest font-bold text-gray-500 mb-4">
        <a href="#" @click.prevent="$emit('back')" class="hover:text-alfie-accent transition">Home</a>
        <i class="fas fa-chevron-right text-[8px] opacity-30"></i>
        <span class="text-alfie-accent">Studio Editor</span>
      </nav>

      <h1 class="text-3xl font-serif text-white mb-2">Your Studio Projects</h1>
      <p class="text-gray-400 text-sm">
        Showcase your heritage work. These case studies appear on your Studio page at
        <span class="text-alfie-accent font-mono">@{{ username }}</span>
      </p>
    </div>

    <!-- Empty state -->
    <div v-if="projects.length === 0" class="text-center py-16 bg-white/5 rounded-2xl border border-dashed border-white/10">
      <div class="text-4xl text-gray-600 mb-4">🧵</div>
      <h2 class="text-xl font-serif text-white mb-2">No projects yet</h2>
      <p class="text-gray-400 text-sm max-w-xs mx-auto">
        Add your first project case study to showcase your heritage craftsmanship to clients.
      </p>
      <button
        @click="openProjectEditor()"
        class="mt-6 px-6 py-3 bg-alfie-accent text-alfie-dark rounded-lg font-bold text-sm uppercase tracking-widest hover:bg-yellow-400 transition shadow-lg"
      >
        Add Your First Project
      </button>
    </div>

    <!-- Projects grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <div
        v-for="project in projects"
        :key="project.id"
        class="bg-alfie-card rounded-2xl overflow-hidden border border-white/5 group hover:border-white/20 transition"
      >
        <div class="relative h-48 overflow-hidden">
          <img
            :src="project.featured_image || 'https://images.unsplash.com/photo-1541963463532-d68292c34b19?auto=format&fit=crop&w=600&q=80'"
            :alt="project.title"
            class="w-full h-full object-cover group-hover:scale-105 transition duration-500"
          />
          <div class="absolute top-3 left-3 bg-black/70 backdrop-blur text-alfie-accent text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">
            {{ project.status }}
          </div>
          <button
            @click.stop="deleteProject(project.id)"
            class="absolute top-3 right-3 w-8 h-8 bg-red-500/90 text-white rounded-full flex items-center justify-center hover:bg-red-500 transition opacity-0 group-hover:opacity-100"
            title="Delete project"
          >
            <i class="fas fa-trash text-xs"></i>
          </button>
        </div>

        <div class="p-5">
          <h3 class="text-white font-serif text-lg mb-2 line-clamp-2">{{ project.title }}</h3>
          <p class="text-gray-400 text-xs mb-3 line-clamp-2">{{ project.description }}</p>

          <div class="flex items-center justify-between mb-3">
            <span class="text-alfie-accent text-[10px] font-bold uppercase tracking-wider">
              TSh {{ project.price_range }}
            </span>
            <span class="text-gray-500 text-[10px]">
              {{ new Date(project.created_at).toLocaleDateString() }}
            </span>
          </div>

          <div class="flex gap-2">
            <button
              @click="openProjectEditor(project)"
              class="flex-1 py-2 bg-white/5 hover:bg-white/10 rounded-lg text-[10px] font-bold text-white uppercase tracking-wider transition"
            >
              Edit
            </button>
            <button
              v-if="project.status === 'draft'"
              @click="publishProject(project.id)"
              class="flex-1 py-2 bg-alfie-accent text-alfie-dark rounded-lg text-[10px] font-bold uppercase tracking-wider transition shadow-lg"
            >
              Publish
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { db } from '../../db/client'

const props = defineProps({
  username: {
    type: String,
    required: true,
  },
})

const emit = defineEmits(['back'])

const projects = ref([])
const loading = ref(true)
const editingProject = ref(null)

const openProjectEditor = (project = null) => {
  editingProject.value = project
  emit('edit-project', project)
}

const fetchProjects = async () => {
  try {
    const data = await db.runAction('get_studio_projects', {
      designerId: props.username,
      status: 'all',
    })
    projects.value = data.projects || []
  } catch (e) {
    console.error('Failed to fetch studio projects:', e)
    // Fallback: show empty
    projects.value = []
  } finally {
    loading.value = false
  }
}

const deleteProject = async (id) => {
  if (!confirm('Delete this project? This cannot be undone.')) return
  try {
    await db.runAction('delete_studio_project', { projectId: id })
    projects.value = projects.value.filter(p => p.id !== id)
  } catch (e) {
    console.error('Failed to delete project:', e)
    alert('Failed to delete project')
  }
}

const publishProject = async (id) => {
  try {
    const project = projects.value.find(p => p.id === id)
    await db.runAction('update_studio_project', {
      projectId: id,
      ...project,
      status: 'published',
    })
    const idx = projects.value.findIndex(p => p.id === id)
    if (idx !== -1) {
      projects.value[idx].status = 'published'
    }
  } catch (e) {
    console.error('Failed to publish project:', e)
    alert('Failed to publish project')
  }
}

onMounted(fetchProjects)
</script>

<style scoped>
.studio-editor-header {
  margin-bottom: 2rem;
}
</style>
