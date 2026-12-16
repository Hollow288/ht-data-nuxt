<script setup lang="ts">
import FileUploadField from '~/components/FileUploadField.vue'
import EncodeTextPane from './EncodeTextPane.vue'
import { decodeImage, decodeText, encodeText } from '~/utils/tools/base64'
import { unicodeDecode, unicodeEncode } from '~/utils/tools/text'

const modes = {
  image: { label: 'Base64', icon: 'ri-image-line' },
  base64: {
    label: 'Base64', icon: 'ri-text',
    encode: encodeText, decode: decodeText, sample: '你好 Hollow 🌍',
    error: '请检查 Base64 格式和 UTF-8 文字编码。'
  },
  url: {
    label: 'URL', icon: 'ri-link',
    encode: encodeURIComponent, decode: decodeURIComponent, sample: 'https://example.com/搜索?q=你好 世界&lang=zh',
    error: 'URL 编码无效，请检查百分号转义和 UTF-8 编码。'
  },
  unicode: {
    label: 'Unicode', icon: 'ri-translate-2',
    encode: unicodeEncode, decode: unicodeDecode, sample: '你好世界 Hello! 🌍',
    error: 'Unicode 转义无效，请检查码点范围。'
  }
}
type Mode = keyof typeof modes
const mode = ref<Mode>('image')
const emptyDraft = () => ({ encoded: '', text: '', error: '' })
const drafts = reactive({ image: emptyDraft(), base64: emptyDraft(), url: emptyDraft(), unicode: emptyDraft() })
const encodedExample = computed(() => {
  if (mode.value === 'image') return 'Base64 或 data:image/…;base64,…'
  const codec = modes[mode.value]
  return codec.encode(codec.sample)
})
const current = computed(() => drafts[mode.value])
const imageFile = shallowRef<File>()
const reading = ref(false)
let reader: FileReader | undefined

function stopReading() {
  reader?.abort()
  reader = undefined
  reading.value = false
}
onBeforeUnmount(stopReading)

function clear() {
  if (mode.value === 'image') {
    stopReading()
    imageFile.value = undefined
  }
  drafts[mode.value] = emptyDraft()
}

function edit(side: 'encoded' | 'text', value: string) {
  const draft = current.value
  draft[side] = value
  draft.error = ''
  if (mode.value === 'image') {
    stopReading()
    imageFile.value = undefined
    if (!value.trim()) return
    try {
      imageFile.value = decodeImage(value)
    } catch {
      draft.error = '无法解析图片，请检查 Base64 数据。'
    }
    return
  }

  const codec = modes[mode.value]
  const other = side === 'encoded' ? 'text' : 'encoded'
  try {
    draft[other] = side === 'encoded' ? codec.decode(value) : codec.encode(value)
  } catch {
    draft[other] = ''
    draft.error = codec.error
  }
}

function selectFile(file: File) {
  const draft = drafts.image
  stopReading()
  if (!file.type.startsWith('image/')) {
    draft.error = '请选择图片文件。'
    return
  }
  if (file.size > 50 * 1024 * 1024) {
    draft.error = '图片大小不能超过 50 MB。'
    return
  }
  draft.error = ''
  reading.value = true
  const selected = new FileReader()
  reader = selected
  selected.onload = () => {
    draft.encoded = String(selected.result)
    imageFile.value = file
    draft.error = ''
  }
  selected.onerror = () => {
    draft.error = '图片读取失败，请重新选择。'
  }
  selected.onloadend = () => {
    reader = undefined
    reading.value = false
  }
  selected.readAsDataURL(file)
}

function previewFailed() {
  imageFile.value = undefined
  drafts.image.error = '无法预览，请检查图片数据或格式。'
}
</script>

<template>
  <div class="converter">
    <div class="conversion-modes" role="group" aria-label="转换方式">
      <button v-for="(item, key) in modes" :key="key" type="button" :aria-pressed="mode === key" @click="mode = key">
        <i :class="item.icon" aria-hidden="true" />
        {{ item.label }} / {{ key === 'image' ? '图片' : '文字' }}
      </button>
    </div>

    <div :key="mode" class="conversion-panes">
      <EncodeTextPane :label="modes[mode].label" :placeholder="encodedExample"
        :model-value="current.encoded" @update:model-value="edit('encoded', $event)" @paste-image="selectFile"
        :accept-image="mode === 'image'">
        <button type="button" class="icon-action" title="清空两侧" aria-label="清空两侧"
          :disabled="!current.encoded && !current.text && !current.error && !(mode === 'image' && reading)" @click="clear">
          <i class="ri-eraser-line" aria-hidden="true" />
        </button>
      </EncodeTextPane>

      <section v-if="mode === 'image'" class="image-pane" @error.capture="previewFailed">
        <div class="pane-heading">
          <h2>图片</h2>
          <span>{{ reading ? '正在读取…' : imageFile?.type || '最大 50 MB' }}</span>
        </div>
        <FileUploadField class="image-field" :file="imageFile" accept="image/*" paste-enabled
          title="选择图片" @select="selectFile">
          <template #actions="{ file, previewUrl, choose }">
            <button type="button" class="icon-action" title="替换图片" aria-label="替换图片" @click="choose">
              <i class="ri-upload-2-line" aria-hidden="true" />
            </button>
            <a class="icon-action" :href="previewUrl" :download="file.name" title="下载图片" aria-label="下载图片">
              <i class="ri-download-2-line" aria-hidden="true" />
            </a>
          </template>
        </FileUploadField>
      </section>
      <EncodeTextPane v-else label="文字" :placeholder="current.error ? '' : modes[mode].sample"
        :model-value="current.text" @update:model-value="edit('text', $event)">
        <button type="button" class="icon-action" title="填入示例" aria-label="填入示例" @click="edit('text', modes[mode].sample)">
          <i class="ri-file-text-line" aria-hidden="true" />
        </button>
      </EncodeTextPane>
      <p v-if="current.error" class="tool-error" role="alert">{{ current.error }}</p>
    </div>
  </div>
</template>

<style scoped>
.converter { --pane-height: clamp(320px, 46vh, 550px); }
.conversion-modes { display: inline-grid; grid-template-columns: repeat(4, auto); max-width: 100%; gap: 4px; padding: 4px; background: var(--bg-soft); border: 1px solid var(--border-color); border-radius: 8px; }
.conversion-modes button { display: flex; align-items: center; justify-content: center; gap: 7px; padding: 8px 16px; border: 1px solid transparent; border-radius: 5px; background: transparent; color: var(--text-secondary); font-size: 14px; font-weight: 550; line-height: 1.5; white-space: nowrap; }
.conversion-modes button i { font-size: 17px; line-height: 1; }
.conversion-modes button:hover { color: var(--accent-hover); background: var(--accent-soft); }
.conversion-modes button[aria-pressed="true"] { color: var(--accent-hover); border-color: var(--border-color); background: var(--bg-card); box-shadow: var(--shadow-card); }
.conversion-modes button:focus-visible { outline-offset: -2px; }
.conversion-panes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-top: 20px; }
.conversion-panes .tool-error { grid-column: 1 / -1; margin: 0; }
.conversion-panes :deep(.pane-heading) { display: flex; align-items: center; gap: 10px; min-height: 36px; margin-bottom: 10px; }
.conversion-panes :deep(.pane-heading h2) { flex-shrink: 0; font-size: 17px; letter-spacing: 0; }
.conversion-panes :deep(.pane-heading span) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; color: var(--text-muted); }
.conversion-panes :deep(.icon-action) { display: inline-grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 5px; background: none; color: var(--text-secondary); font-size: 18px; }
.conversion-panes :deep(.icon-action:disabled) { opacity: .45; }
.conversion-panes :deep(.icon-action:hover:not(:disabled)) { color: var(--accent-hover); background: var(--accent-soft); }
.conversion-panes :deep(.icon-action:focus-visible) { outline-offset: -2px; }
.image-pane { min-width: 0; }
.image-pane .image-field { --file-upload-height: calc(var(--pane-height) - 2px); }
.image-field :deep(.file-upload__selected) { grid-template-rows: minmax(0, 1fr) 48px; }
.image-field :deep(.file-upload__name) { -webkit-line-clamp: 1; }
@media (max-width: 760px) {
  .converter { --pane-height: clamp(170px, 22svh, 260px); }
  .conversion-panes { grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 12px; }
  .conversion-panes .tool-error { grid-row: 2; }
  .conversion-panes :deep(.pane-heading) { margin-bottom: 6px; }
  .conversion-modes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .conversion-modes button { padding: 8px 2px; gap: 5px; }
}
@media (max-width: 340px) {
  .conversion-modes button i { display: none; }
}
</style>
