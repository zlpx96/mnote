<template>
  <div class="lightbox-overlay" @click.self="emit('close')">
    <div class="lightbox-toolbar">
      <span class="lightbox-name">{{ fileName }}</span>
      <button class="lightbox-download" @click="download" :disabled="!src">下载</button>
      <button class="lightbox-close" @click="emit('close')">✕</button>
    </div>
    <div v-if="loading" class="lightbox-status">加载中...</div>
    <div v-else-if="error" class="lightbox-status lightbox-error">{{ error }}</div>
    <img v-else :src="src" class="lightbox-img" :alt="fileName" />
  </div>
</template>

<script setup>
const props = defineProps({
  src: { type: String, default: '' },
  fileName: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close'])

function download() {
  if (!props.src) return
  const a = document.createElement('a')
  a.href = props.src
  a.download = props.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}
</script>

<style scoped>
.lightbox-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  flex-direction: column;
}

.lightbox-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  color: white;
  flex-shrink: 0;
}

.lightbox-name {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.lightbox-download {
  background: rgba(255, 255, 255, 0.15);
  border: none;
  color: white;
  font-size: 14px;
  padding: 6px 14px;
  border-radius: 6px;
}

.lightbox-download:disabled {
  opacity: 0.4;
}

.lightbox-close {
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  padding: 4px 8px;
}

.lightbox-status {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 15px;
}

.lightbox-error {
  color: #ff8b8b;
}

.lightbox-img {
  max-width: 90vw;
  max-height: 85vh;
  object-fit: contain;
  margin: auto;
}
</style>
