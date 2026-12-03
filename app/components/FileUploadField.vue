<script setup lang="ts">
const props = withDefaults(defineProps<{
  file?: File | null
  accept?: string
  title: string
  description?: string
  icon?: string
  fileLabel?: string
  disabled?: boolean
  compact?: boolean
  pasteEnabled?: boolean
}>(), {
  icon: 'ri-image-add-line',
  fileLabel: '图片',
  disabled: false,
})

const emit = defineEmits<{
  select: [file: File, fromClipboard: boolean]
  remove: []
}>()
defineSlots<{
  preview?: (props: { file: File; previewUrl: string }) => unknown
  meta?: (props: { file: File }) => unknown
  actions?: (props: { file: File; disabled: boolean; choose: () => void; remove: () => void }) => unknown
  hint?: () => unknown
}>()

const input = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const previewUrl = ref('')
const sizeText = computed(() => {
  const size = props.file?.size ?? 0
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(2)} MB`
})
const descriptionId = useId()
const hintId = useId()

watch(() => props.file, (file, _, onCleanup) => {
  previewUrl.value = ''
  if (!file || import.meta.server) return
  const isImage = file.type
    ? file.type.startsWith('image/')
    : /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(file.name)
  if (!isImage) return
  const url = URL.createObjectURL(file)
  previewUrl.value = url
  onCleanup(() => URL.revokeObjectURL(url))
}, { immediate: true })

function choose() {
  if (!props.disabled) input.value?.click()
}

function remove() {
  if (!props.disabled) emit('remove')
}

function select(file?: File, fromClipboard = false) {
  if (file && !props.disabled) emit('select', file, fromClipboard)
}

function onChange(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  select(file)
}

function onDragLeave(event: DragEvent) {
  const zone = event.currentTarget as HTMLElement
  if (!(event.relatedTarget instanceof Node) || !zone.contains(event.relatedTarget)) dragging.value = false
}

function onDrop(event: DragEvent) {
  dragging.value = false
  select(event.dataTransfer?.files[0])
}

function onPaste(event: ClipboardEvent) {
  if (!props.pasteEnabled || props.disabled || event.defaultPrevented) return
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest(
    'textarea, select, [role="textbox"], input:not([type="radio"], [type="checkbox"], [type="range"])',
  ))) return

  const data = event.clipboardData
  const file = data?.files[0]
    ?? Array.from(data?.items ?? []).find(item => item.kind === 'file')?.getAsFile()
  if (!file) return
  event.preventDefault()
  select(file, true)
}

onMounted(() => document.addEventListener('paste', onPaste))
onUnmounted(() => document.removeEventListener('paste', onPaste))
</script>

<template>
  <div class="file-upload" :class="{ 'file-upload--compact': compact }">
    <input ref="input" type="file" :accept="accept" :disabled="disabled" hidden @change="onChange" />
    <div class="file-upload__zone" :class="{ 'file-upload__zone--dragging': dragging && !disabled }"
      @dragover.prevent="dragging = !disabled" @dragleave.prevent="onDragLeave" @drop.prevent="onDrop">
      <button v-if="!file" type="button" class="file-upload__trigger" :disabled="disabled"
        :aria-describedby="[description && descriptionId, $slots.hint && hintId].filter(Boolean).join(' ') || undefined"
        @click="choose">
        <i :class="icon" aria-hidden="true" />
        <span>{{ title }}</span>
        <small v-if="description" :id="descriptionId">{{ description }}</small>
      </button>
      <div v-else class="file-upload__selected">
        <div class="file-upload__preview">
          <slot name="preview" :file="file" :preview-url="previewUrl">
            <img v-if="previewUrl" :src="previewUrl" alt="所选图片预览" draggable="false" />
            <i v-else :class="/\.pdf$/i.test(file.name) ? 'ri-file-pdf-2-line' : 'ri-file-line'" aria-hidden="true" />
          </slot>
        </div>
        <div class="file-upload__toolbar">
          <div class="file-upload__info">
            <span class="file-upload__name" :title="file.name">{{ file.name }}</span>
            <div v-if="compact || $slots.meta" class="file-upload__meta"><slot name="meta" :file="file">{{ sizeText }}</slot></div>
          </div>
          <div class="file-upload__actions">
            <slot name="actions" :file="file" :disabled="disabled" :choose="choose" :remove="remove">
              <button type="button" :title="`更换${fileLabel}`" :aria-label="`更换${fileLabel}`" :disabled="disabled" @click="choose">
                <i class="ri-image-add-line" aria-hidden="true" />
              </button>
              <button type="button" :title="`移除${fileLabel}`" :aria-label="`移除${fileLabel}`" :disabled="disabled" @click="remove">
                <i class="ri-close-line" aria-hidden="true" />
              </button>
            </slot>
          </div>
        </div>
      </div>
    </div>
    <div v-if="$slots.hint" :id="hintId"><slot name="hint" /></div>
  </div>
</template>

<style scoped>
.file-upload { --file-upload-height: 222px; min-width: 0; }
.file-upload__zone { min-width: 0; overflow: hidden; border: 1px dashed var(--border-color); border-radius: 8px; background: var(--bg-soft); }
.file-upload__zone--dragging, .file-upload__zone:focus-within { border-color: var(--accent); background: var(--accent-soft); }
.file-upload__trigger { display: grid; place-content: center; justify-items: center; gap: 8px; width: 100%; min-height: var(--file-upload-height); padding: 14px; border: 0; color: var(--text-main); background: transparent; text-align: center; overflow-wrap: anywhere; }
.file-upload__trigger:hover:not(:disabled) { background: var(--accent-soft); }
.file-upload__trigger:focus-visible { outline-offset: -3px; }
.file-upload__trigger > i { color: var(--accent); font-size: 28px; }
.file-upload__trigger > small { color: var(--text-muted); font-size: 13px; }
.file-upload__selected { display: grid; grid-template-rows: minmax(0, 1fr) 44px; height: var(--file-upload-height); }
.file-upload__preview { display: grid; place-items: center; min-width: 0; min-height: 0; overflow: hidden; }
.file-upload__preview > img { width: 100%; height: 100%; min-height: 0; padding: 12px; object-fit: contain; }
.file-upload__preview > i, .file-upload__preview > :slotted(i) { color: var(--accent); font-size: 28px; }
.file-upload__toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 0 8px 0 12px; border-top: 1px solid var(--border-color); background: var(--bg-card); }
.file-upload__info { min-width: 0; }
.file-upload__name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; font-size: 13px; line-height: 18px; color: var(--text-secondary); }
.file-upload__meta { margin-top: 2px; color: var(--text-muted); font-size: 13px; }
.file-upload__actions { display: flex; align-items: center; flex-shrink: 0; gap: 4px; }
.file-upload__actions > button { display: inline-grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: var(--text-secondary); font-size: 17px; }
.file-upload__actions > button:hover:not(:disabled), .file-upload__actions > button:focus-visible { color: var(--accent); background: var(--accent-soft); }
.file-upload__actions > button:focus-visible { outline-offset: -2px; }
.file-upload button:disabled { opacity: .5; cursor: default; }
.file-upload--compact { --file-upload-height: 192px; }
.file-upload--compact .file-upload__selected { grid-template-columns: 64px minmax(0, 1fr); grid-template-rows: auto; align-items: center; gap: 12px; height: auto; padding: 14px; }
.file-upload--compact .file-upload__preview { width: 64px; height: 64px; border: 1px solid var(--border-color); border-radius: 5px; background: var(--bg-card); }
.file-upload--compact .file-upload__preview > img { padding: 0; }
.file-upload--compact .file-upload__toolbar { padding: 0; border: 0; background: transparent; }
@media (max-width: 700px) {
  .file-upload { --file-upload-height: 190px; }
  .file-upload--compact { --file-upload-height: 162px; }
}
</style>
