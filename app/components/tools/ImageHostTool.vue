<script setup lang="ts">
import { NButton } from 'naive-ui'
import type { BaseRes } from '~/types/api'
import { BaseAPI } from '~/utils/api'
import { rotateImage } from '~/utils/image-rotation'
import FileUploadField from '~/components/FileUploadField.vue'
import ImageThumb from '~/components/ImageThumb.vue'

interface Quota { limit: number; remaining: number; resetAt: string }
interface UploadResult { url: string; expiresAt: string; quota: Quota }
interface UploadedImage { url: string; name: string; expiresAt: string; uploadedAt: number }

const retentionOptions = [7, 15, 30]
const supportedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
const maxBytes = 10 * 1024 * 1024
const historyKeyPrefix = 'image-host:upload:'
const expiresFormatter = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai',
})

const file = shallowRef<File>()
const retention = ref(7)
const uploading = ref(false)
const rotating = ref(false)
const isWorking = computed(() => uploading.value || rotating.value)
const error = ref('')
const result = ref<UploadedImage>()
const quota = ref<Quota>()
const history = ref<UploadedImage[]>([])
const historyError = ref('')
const unavailableThumbnails = ref<Record<string, boolean>>({})
const now = ref(0)
const historyRows = computed(() => history.value.map(image => ({
  ...image, expired: Date.parse(image.expiresAt) <= now.value,
})))
const { labels, copy } = useToolClipboard()
let quotaRequest = 0
let historyTimer: number | undefined
let originalFile: File | undefined
let appliedRotation = 0

function isValidImageUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:')
      && !parsed.pathname.startsWith('/hotta-api/image-host/files/')
  } catch {
    return false
  }
}

function parseHistoryRecord(record: string): UploadedImage | undefined {
  try {
    const image = JSON.parse(record) as Partial<UploadedImage> | null
    if (typeof image?.url === 'string'
      && isValidImageUrl(image.url)
      && typeof image.name === 'string'
      && typeof image.expiresAt === 'string' && Number.isFinite(Date.parse(image.expiresAt))
      && typeof image.uploadedAt === 'number' && Number.isFinite(image.uploadedAt)) {
      return { url: image.url, name: image.name, expiresAt: image.expiresAt, uploadedAt: image.uploadedAt }
    }
  } catch {
    // 跳过损坏的单条记录。
  }
}

function loadHistory() {
  try {
    const saved: UploadedImage[] = []
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (!key?.startsWith(historyKeyPrefix)) continue
      const record = localStorage.getItem(key)
      const image = record && parseHistoryRecord(record)
      if (image) saved.push(image)
    }
    history.value = saved.sort((a, b) => b.uploadedAt - a.uploadedAt)
    historyError.value = ''
  } catch {
    historyError.value = '当前无法读取浏览器中的上传记录。'
  }
}

function saveHistory(image: UploadedImage) {
  history.value = [image, ...history.value.filter(previous => previous.url !== image.url)]
  try {
    localStorage.setItem(historyKeyPrefix + image.url, JSON.stringify(image))
    historyError.value = ''
  } catch {
    historyError.value = '本次上传记录未能保存到浏览器。'
  }
}

function syncHistory(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(historyKeyPrefix)) loadHistory()
}

function clearFile() {
  if (isWorking.value) return
  originalFile = undefined
  appliedRotation = 0
  file.value = undefined
  result.value = undefined
  error.value = ''
}

function selectFile(selected: File) {
  if (isWorking.value) return
  clearFile()
  if (selected.type && !supportedTypes.includes(selected.type)) {
    error.value = '请选择 JPG、PNG、GIF 或 WebP 图片。'
    return
  }
  if (!selected.size || selected.size > maxBytes) {
    error.value = selected.size ? '图片不能超过 10 MB。' : '请选择非空图片。'
    return
  }
  originalFile = selected
  file.value = selected
}

async function applyImageRotation(degrees: number) {
  if (isWorking.value) throw new Error('当前图片处理中，请稍后再调整方向')
  const source = originalFile
  if (!source || degrees === 0) return

  const nextRotation = (appliedRotation + degrees) % 360
  const outputType = source.type === 'image/jpeg' || source.type === 'image/webp' ? source.type : 'image/png'
  rotating.value = true
  try {
    const rotated = await rotateImage(source, nextRotation, { outputType, rejectAnimated: true })
    if (source !== originalFile) return
    if (rotated.size > maxBytes) throw new Error('调整后的图片超过 10 MB，请先缩小图片后重试')
    file.value = rotated
    appliedRotation = nextRotation
    result.value = undefined
    error.value = ''
  } finally {
    rotating.value = false
  }
}

async function loadQuota() {
  const version = ++quotaRequest
  try {
    const response = await BaseAPI.apiGet<BaseRes<Quota>>('image-host/quota')
    if (version === quotaRequest && response.code === 200) quota.value = response.data
  } catch {
    // 上传时仍由服务端校验额度。
  }
}

async function upload() {
  const selected = file.value
  if (!selected || isWorking.value) return
  quotaRequest++
  uploading.value = true
  error.value = ''
  result.value = undefined
  try {
    const response = await BaseAPI.apiPost<BaseRes<UploadResult>>('image-host/upload', selected, {
      query: { days: retention.value },
      headers: { 'Content-Type': 'application/octet-stream' },
    })
    if (response.code !== 200 || !response.data) {
      error.value = response.msg || '上传失败，请稍后再试。'
      return
    }
    if (!isValidImageUrl(response.data.url)) {
      error.value = '返回的图片链接无效。'
      return
    }
    quota.value = response.data.quota
    const image = {
      url: response.data.url,
      name: selected.name,
      expiresAt: response.data.expiresAt,
      uploadedAt: Date.now(),
    }
    result.value = image
    saveHistory(image)
  } catch (cause) {
    const failure = cause as { statusCode?: number; data?: { msg?: string } }
    error.value = failure?.data?.msg || (failure?.statusCode === 413
      ? '图片超过上传大小限制。'
      : '上传失败，请稍后再试。')
  } finally {
    uploading.value = false
    if (error.value) void loadQuota()
  }
}

onMounted(() => {
  loadHistory()
  now.value = Date.now()
  historyTimer = window.setInterval(() => { now.value = Date.now() }, 60_000)
  window.addEventListener('storage', syncHistory)
  void loadQuota()
})
onUnmounted(() => {
  originalFile = undefined
  window.clearInterval(historyTimer)
  window.removeEventListener('storage', syncHistory)
})
</script>

<template>
  <div class="image-host-layout">
    <div class="tool-panel image-host-panel image-host-main">
      <form :aria-busy="isWorking" @submit.prevent="upload">
        <header class="upload-heading">
          <div class="upload-heading-text">
            <h2>上传图片</h2>
            <p v-if="quota" class="upload-quota" aria-live="polite">今日剩余 {{ quota.remaining }} / {{ quota.limit }} 次</p>
          </div>
          <NButton class="submit-image" type="primary" attr-type="submit" :loading="isWorking" :disabled="!file || isWorking">
            <template #icon><i class="ri-upload-cloud-2-line" aria-hidden="true" /></template>
            {{ rotating ? '调整中…' : uploading ? '上传中…' : '开始上传' }}
          </NButton>
        </header>

        <FileUploadField :file="file" :accept="supportedTypes.join(',')" :disabled="isWorking" compact paste-enabled
          icon="ri-upload-cloud-2-line" title="点击、拖拽或粘贴图片" description="JPG、PNG、GIF、WebP · 单张最大 10 MB"
          @select="selectFile" @remove="clearFile">
          <template #preview="{ previewUrl }">
            <ImageThumb v-if="previewUrl" :src="previewUrl" alt="所选图片预览" fit="contain"
              :apply-rotation="applyImageRotation" :rotation-disabled="isWorking"
              rotation-hint="确认后将按当前方向上传图片" />
            <i v-else class="ri-file-line" aria-hidden="true" />
          </template>
        </FileUploadField>

        <div class="retention-setting">
          <span id="image-retention-label" class="retention-label">保留时间</span>
          <fieldset class="retention-options" :disabled="isWorking" aria-labelledby="image-retention-label">
            <label v-for="days in retentionOptions" :key="days">
              <input v-model="retention" type="radio" name="retention" :value="days" />
              <span>{{ days }} 天</span>
            </label>
          </fieldset>
        </div>
        <p v-if="error" class="tool-error" role="alert">{{ error }}</p>
      </form>

      <section v-if="result" class="image-host-result" aria-labelledby="image-host-result">
        <header class="panel-heading">
          <h2 id="image-host-result">图片链接</h2>
          <span class="upload-quota">到期时间 {{ expiresFormatter.format(new Date(result.expiresAt)) }}（北京时间）</span>
        </header>
        <div class="link-actions">
          <input :value="result.url" class="tool-input mono" aria-label="图片直链" readonly
            @focus="($event.target as HTMLInputElement).select()" />
          <button type="button" class="tool-button" @click="copy(result.url, 'link')">
            <i class="ri-file-copy-line" aria-hidden="true" />{{ labels.link || '复制链接' }}
          </button>
        </div>
        <div class="tool-actions result-actions">
          <button type="button" class="tool-button" @click="copy(`![图片](${result.url})`, 'markdown')">
            <i class="ri-markdown-line" aria-hidden="true" />{{ labels.markdown || '复制 Markdown' }}
          </button>
          <a :href="result.url" target="_blank" rel="noopener noreferrer" class="tool-button">
            <i class="ri-external-link-line" aria-hidden="true" />打开图片
          </a>
        </div>
      </section>
    </div>

    <aside class="tool-panel image-host-panel image-history" aria-labelledby="image-history-title">
      <h2 id="image-history-title">已上传图片</h2>
      <p class="history-note">记录仅保存在此浏览器，清除本站数据后会消失。</p>
      <p v-if="historyError" class="tool-error" role="status">{{ historyError }}</p>
      <p v-if="!historyRows.length" class="history-empty">暂无上传记录</p>
      <ul v-else class="history-list" tabindex="0">
        <li v-for="image in historyRows" :key="image.url" class="history-row">
          <div class="history-thumbnail" aria-hidden="true">
            <img v-if="!image.expired && !unavailableThumbnails[image.url]" :src="image.url" alt=""
              loading="lazy" @error="unavailableThumbnails[image.url] = true" />
            <i v-else class="ri-image-line" />
          </div>
          <div class="history-details">
            <a v-if="!image.expired" :href="image.url" target="_blank" rel="noopener noreferrer"
              class="history-name" :title="image.name">{{ image.name }}</a>
            <span v-else class="history-name" :title="image.name">{{ image.name }}</span>
            <time :datetime="image.expiresAt">{{ image.expired ? '已到期' : '到期' }} {{ expiresFormatter.format(new Date(image.expiresAt)) }}</time>
          </div>
          <button v-if="!image.expired" type="button" class="image-icon-button"
            :title="labels[image.url] || '复制链接'" :aria-label="labels[image.url] || `复制 ${image.name} 的链接`"
            @click="copy(image.url, image.url)">
            <i :class="labels[image.url] === '已复制' ? 'ri-check-line' : 'ri-file-copy-line'" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.image-host-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, .48fr); gap: 20px; align-items: start; }
.image-host-main { min-width: 0; box-shadow: var(--shadow-card); }
.tool-panel.image-host-panel { border-radius: 8px; }
.upload-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 24px; }
.upload-heading-text { min-width: 0; min-height: 44px; }
.upload-heading h2 { font-size: 20px; font-weight: 700; }
.submit-image { min-width: 104px; flex-shrink: 0; }
.upload-quota { color: var(--text-muted); font-size: 13px; overflow-wrap: anywhere; }
.upload-heading .upload-quota { margin-top: 4px; }
.history-name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.image-icon-button { display: inline-grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: var(--text-secondary); font-size: 17px; }
.image-icon-button:hover, .image-icon-button:focus-visible { color: var(--accent); background: var(--accent-soft); }
.image-icon-button:focus-visible { outline-offset: -2px; }
.retention-setting { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; margin-top: 20px; padding-block: 8px; }
.retention-label { flex: 0 0 90px; color: var(--text-secondary); font-size: 14px; font-weight: 600; }
.retention-options { display: flex; min-width: 0; margin: 0; padding: 0; border: 0; }
.retention-options label { position: relative; }
.retention-options input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.retention-options span { display: grid; place-items: center; min-width: 64px; min-height: 36px; border: 1px solid var(--border-color); color: var(--text-secondary); font-size: 14px; cursor: pointer; }
.retention-options label + label span { border-left: 0; }
.retention-options label:first-child span { border-radius: 6px 0 0 6px; }
.retention-options label:last-child span { border-radius: 0 6px 6px 0; }
.retention-options input:checked + span { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.retention-options input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: -2px; }
.retention-options:disabled { opacity: .6; }
.retention-options:disabled span { cursor: default; }
.image-host-result { margin-top: 26px; padding-top: 22px; border-top: 1px solid var(--border-color); }
.link-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.link-actions input { flex: 1 1 230px; padding: 7px 10px; }
.link-actions .tool-button, .result-actions .tool-button { gap: 6px; }
.result-actions { margin-top: 10px; }
.history-note, .history-empty { color: var(--text-muted); font-size: 13px; }
.history-note { margin: 6px 0 14px; line-height: 1.65; }
.history-empty { display: grid; place-items: center; min-height: 136px; border-top: 1px solid var(--border-color); }
.history-list { max-height: 456px; overflow-y: auto; margin: 0; padding: 0; border-top: 1px solid var(--border-color); list-style: none; }
.history-list:focus-visible { outline-offset: -2px; }
.history-row { display: grid; grid-template-columns: 48px minmax(0, 1fr) 32px; align-items: center; gap: 10px; min-height: 68px; padding: 10px 0; }
.history-row + .history-row { border-top: 1px solid var(--border-color); }
.history-thumbnail { display: grid; place-items: center; width: 48px; height: 48px; overflow: hidden; border: 1px solid var(--border-color); border-radius: 5px; background: var(--bg-soft); color: var(--text-muted); }
.history-thumbnail img { width: 100%; height: 100%; object-fit: cover; }
.history-details { display: grid; min-width: 0; gap: 3px; }
.history-name { color: var(--text-main); font-size: 14px; line-height: 1.35; }
a.history-name:hover { color: var(--accent); text-decoration: underline; }
.history-details time { color: var(--text-muted); font-size: 12px; overflow-wrap: anywhere; }
@media (max-width: 900px) {
  .image-host-layout { grid-template-columns: minmax(0, 1fr); gap: 0; }
}
@media (max-width: 700px) {
  .upload-heading { flex-wrap: wrap; }
  .upload-heading-text, .retention-label { flex-basis: 100%; }
}
</style>
