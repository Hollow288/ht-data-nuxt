<script setup lang="ts">
defineProps<{ label: string; placeholder: string; acceptImage?: boolean }>()
const value = defineModel<string>({ required: true })
const emit = defineEmits<{ pasteImage: [file: File] }>()
const { labels, copy } = useToolClipboard()

function pasteImage(event: ClipboardEvent) {
  const file = event.clipboardData?.files[0]
  if (!file?.type.startsWith('image/')) return
  event.preventDefault()
  emit('pasteImage', file)
}
</script>

<template>
  <section class="text-pane">
    <div class="pane-heading">
      <h2>{{ label }}</h2>
      <span :aria-live="labels.default ? 'polite' : 'off'">{{ labels.default || value.length.toLocaleString('zh-CN') + ' 个字符' }}</span>
      <div class="pane-actions">
        <slot />
        <button type="button" class="icon-action" :title="'复制' + label" :aria-label="'复制' + label"
          :disabled="!value" @click="copy(value)">
          <i :class="labels.default === '已复制' ? 'ri-check-line' : 'ri-file-copy-line'" aria-hidden="true" />
        </button>
      </div>
    </div>
    <textarea v-model="value" class="pane-input" :aria-label="label" :placeholder="placeholder" spellcheck="false"
      autocapitalize="off" autocomplete="off" autocorrect="off" @paste="acceptImage && pasteImage($event)" />
  </section>
</template>

<style scoped>
.text-pane { display: flex; flex-direction: column; min-width: 0; }
.pane-actions { display: flex; flex-shrink: 0; gap: 2px; margin-left: auto; }
.text-pane textarea { flex: 1 0 auto; height: var(--pane-height); overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .text-pane .pane-input { font-size: 16px; }
}
</style>
