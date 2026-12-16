<script setup lang="ts">
import { NPopconfirm, NSelect } from 'naive-ui'
import JsonRequestEditor from './JsonRequestEditor.vue'
import { formatJson, JsonFormatError } from '~/utils/tools/json'
import {
  allowsBody, buildRequest, changeFormType, createDraft, loadRequests, maxTimeoutSeconds, newFormField, parseRequestUrl,
  readParams, readResponse, RequestBodyError, RequestHeaderError, requestKeyPrefix, requestMethods, timeoutError, urlEncodedContentType, writeParams,
  type RequestField, type SavedRequest
} from '~/utils/tools/json-request'

const methodOptions = requestMethods.map(value => ({
  value,
  label: () => h('span', { class: 'request-verb', 'data-method': value }, value)
}))
const parameterTypes = [{ label: 'Text', value: 'text' }, { label: 'File', value: 'file' }]
const bodyModes = [
  { value: 'json', label: 'JSON', title: 'application/json' },
  { value: 'form', label: 'form-data', title: '表单与附件（multipart/form-data）' },
  { value: 'urlencoded', label: 'x-www-form-urlencoded', title: urlEncodedContentType }
] as const
const saved = ref<SavedRequest[]>([])
const filter = ref('')
const visibleRequests = computed(() => {
  const keyword = filter.value.trim().toLowerCase()
  return saved.value.filter(({ draft }) =>
    [draft.name, draft.url, draft.method].some(value => value.toLowerCase().includes(keyword)))
})
const collectionOpen = ref(false)
const drawer = ref<HTMLDialogElement>()
const compact = ref(false)
let viewport: MediaQueryList
function updateViewport() {
  compact.value = viewport.matches
  if (!compact.value) drawer.value?.close()
}

function showCollection() {
  drawer.value?.showModal()
  collectionOpen.value = true
}

const storageError = ref('')
const selectedId = ref('')
const draft = ref(createDraft())
const snapshot = ref(JSON.stringify(draft.value))
const timeoutInput = ref<HTMLInputElement>()
const timeoutIssue = computed(() => timeoutError(draft.value.timeoutSeconds))
const dirty = computed(() => !!timeoutIssue.value || JSON.stringify(createDraft(draft.value)) !== snapshot.value)
const editorKey = ref(0)
const params = ref(readParams(''))
const address = ref<HTMLInputElement>()
const requestTab = ref<'body' | 'params' | 'headers'>('body')
const bodyAllowed = computed(() => allowsBody(draft.value.method))
const editingMultipart = computed(() => requestTab.value === 'body' && draft.value.bodyType === 'form')
const formContentType = computed(() => {
  if (!bodyAllowed.value) return ''
  if (draft.value.bodyType === 'form') return 'multipart/form-data'
  return draft.value.bodyType === 'urlencoded' ? urlEncodedContentType : ''
})
const fileCount = computed(() => draft.value.form.filter(row => row.type === 'file' && row.file).length)
const defaultContentType = computed(() => bodyAllowed.value && draft.value.bodyType === 'json' && draft.value.body.trim()
  && !draft.value.headers.some(row => row.key.trim().toLowerCase() === 'content-type'))
const fields = computed(() => {
  if (requestTab.value === 'body') return draft.value.urlencoded
  return requestTab.value === 'params' ? params.value : draft.value.headers
})
const rows = computed(() => editingMultipart.value ? draft.value.form : fields.value)
const fieldList = ref<HTMLElement>()
const fieldName = computed(() => ({ body: '表单参数', params: '参数', headers: '请求头' })[requestTab.value])
const inputError = ref('')
const response = shallowRef<Awaited<ReturnType<typeof readResponse>>>()
const responsePane = ref<HTMLElement>()
const responseTab = ref<'body' | 'headers'>('body')
const rawView = ref(false)
const responseText = computed(() => {
  const result = response.value
  if (!result) return ''
  if (responseTab.value === 'headers') return result.headers.map(([k, v]) => `${k}: ${v}`).join('\n')
  return rawView.value ? result.raw : result.formatted ?? result.raw
})
const controller = shallowRef<AbortController>()
const sendError = ref('')
const { labels, copy } = useToolClipboard()

function refreshCollection() {
  try {
    saved.value = loadRequests(localStorage)
    storageError.value = ''
    if (!saved.value.some(item => item.id === selectedId.value)) selectedId.value = ''
  } catch {
    storageError.value = '无法读取浏览器中的请求记录。'
  }
}

function syncCollection(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(requestKeyPrefix)) refreshCollection()
}

function openRequest(record?: SavedRequest) {
  if (dirty.value && !window.confirm('当前请求有未保存的更改，确定放弃这些更改吗？')) return
  drawer.value?.close()
  if (record?.id === selectedId.value && !dirty.value) return
  resetEditor(record)
  if (!record) address.value?.focus()
}

function resetEditor(record?: SavedRequest) {
  controller.value?.abort()
  controller.value = undefined
  selectedId.value = record?.id ?? ''
  draft.value = createDraft(record?.draft)
  snapshot.value = JSON.stringify(draft.value)
  editorKey.value++
  params.value = readParams(draft.value.url)
  requestTab.value = bodyAllowed.value ? 'body' : 'params'
  response.value = undefined
  responseTab.value = 'body'
  inputError.value = sendError.value = ''
}

function checkTimeout() {
  if (!timeoutIssue.value) return true
  inputError.value = timeoutIssue.value
  timeoutInput.value?.focus()
  return false
}

function save(asCopy = false) {
  if (!checkTimeout()) return
  let url: URL
  try {
    url = parseRequestUrl(draft.value.url)
  } catch (error) {
    inputError.value = (error as Error).message
    address.value?.focus()
    return
  }
  const data = createDraft(draft.value)
  data.url = data.url.trim()
  data.name = (data.name.trim() || url.host + url.pathname) + (asCopy ? ' 副本' : '')
  const id = (!asCopy && selectedId.value) || crypto.getRandomValues(new Uint32Array(4)).join('-')
  const record: SavedRequest = { id, updatedAt: Date.now(), draft: data }
  try {
    localStorage.setItem(requestKeyPrefix + id, JSON.stringify(record))
  } catch {
    storageError.value = '保存失败，请检查浏览器的存储权限和剩余空间。'
    return
  }
  selectedId.value = id
  // Keep the selected files available for sending after a save.
  draft.value.name = data.name
  draft.value.url = data.url
  snapshot.value = JSON.stringify(data)
  filter.value = ''
  refreshCollection()
}

function removeRequest(id: string) {
  try {
    localStorage.removeItem(requestKeyPrefix + id)
  } catch {
    storageError.value = '删除失败，请检查浏览器的存储权限。'
    return
  }
  if (selectedId.value === id) resetEditor()
  refreshCollection()
}

function fieldCount(rows: RequestField[]) {
  return rows.filter(row => row.key || row.value).length
}

function updateQuery() {
  if (requestTab.value === 'params') draft.value.url = writeParams(draft.value.url, params.value)
}

async function addField() {
  if (editingMultipart.value) draft.value.form.push(newFormField())
  else fields.value.push({ key: '', value: '' })
  await nextTick()
  fieldList.value?.querySelector<HTMLInputElement>('.pair:last-of-type > input')?.focus()
}

function removeField(index: number) {
  if (editingMultipart.value) {
    draft.value.form.splice(index, 1)
    if (!draft.value.form.length) draft.value.form.push(newFormField())
    return
  }
  fields.value.splice(index, 1)
  if (!fields.value.length) fields.value.push({ key: '', value: '' })
  updateQuery()
}

function pickFiles(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  const row = draft.value.form[index]
  if (!input.files?.length || row?.type !== 'file') return
  const [first, ...more] = Array.from(input.files)
  row.file = first
  draft.value.form.splice(index + 1, 0, ...more.map(file => ({ type: 'file' as const, key: row.key, file })))
  input.value = ''
}

function formatBody() {
  try {
    draft.value.body = formatJson(draft.value.body, { expandNested: false }).text
  } catch (error) {
    inputError.value = (error as Error).message
  }
}

watch(draft, () => { inputError.value = '' }, { deep: true })
watch(bodyAllowed, allowed => {
  if (allowed) requestTab.value = 'body'
  else if (requestTab.value === 'body') requestTab.value = 'params'
})

async function send() {
  if (controller.value || !checkTimeout()) return
  inputError.value = sendError.value = ''
  let request
  try {
    request = buildRequest(draft.value)
  } catch (error) {
    inputError.value = (error as Error).message
    if (error instanceof JsonFormatError || error instanceof RequestBodyError) requestTab.value = 'body'
    else if (error instanceof RequestHeaderError) requestTab.value = 'headers'
    else address.value?.focus()
    return
  }

  const { timeoutSeconds } = draft.value
  const active = new AbortController()
  controller.value = active
  response.value = undefined
  responseTab.value = 'body'
  rawView.value = false
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; active.abort() }, Math.round(timeoutSeconds * 1000))
  try {
    const start = performance.now()
    const result = await fetch(request.url, { ...request.options, signal: active.signal })
    const data = await readResponse(result, start)
    if (controller.value === active) response.value = data
  } catch {
    if (controller.value !== active) return
    if (active.signal.aborted) sendError.value = timedOut ? `请求超时（${timeoutSeconds} 秒）` : '请求已取消'
    else sendError.value = '请求失败，请检查地址、网络和接口的跨域设置（CORS）。'
  } finally {
    clearTimeout(timer)
    if (controller.value === active) {
      controller.value = undefined
      if (window.matchMedia('(max-width: 780px)').matches) {
        responsePane.value?.scrollIntoView({ block: 'nearest' })
      }
    }
  }
}

function bytesLabel(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`
}

onMounted(() => {
  viewport = window.matchMedia('(max-width: 1100px)')
  updateViewport()
  viewport.addEventListener('change', updateViewport)
  refreshCollection()
  window.addEventListener('storage', syncCollection)
})
onBeforeUnmount(() => {
  viewport.removeEventListener('change', updateViewport)
  drawer.value?.close()
  controller.value?.abort()
  window.removeEventListener('storage', syncCollection)
})
</script>

<template>
  <div class="request-client" @keydown.ctrl.s.prevent="save()" @keydown.meta.s.prevent="save()"
    @keydown.ctrl.enter.capture.stop.prevent="send" @keydown.meta.enter.capture.stop.prevent="send">
    <button type="button" class="collection-toggle" title="请求目录" aria-label="打开请求目录"
      aria-haspopup="dialog" aria-controls="request-collection" :aria-expanded="collectionOpen" @click="showCollection">
      <i class="ri-list-check" aria-hidden="true" />
    </button>
    <dialog id="request-collection" ref="drawer" class="request-drawer" aria-label="请求目录"
      @close="collectionOpen = false" @click.self="drawer?.close()" />
    <Teleport to="#request-collection" :disabled="!compact">
      <aside class="collection" aria-label="已保存的请求">
        <div class="toolbar">
          <h2><i class="ri-folder-3-line" aria-hidden="true" /> {{ compact ? '请求目录' : '已保存' }} <span>{{ saved.length }}</span></h2>
          <button type="button" class="command" aria-label="新建请求" @click="openRequest()">
            <i class="ri-add-line" aria-hidden="true" />新建
          </button>
          <button v-if="compact" type="button" class="icon close-drawer" aria-label="关闭请求目录" title="关闭请求目录" autofocus @click="drawer?.close()">
            <i class="ri-close-line" aria-hidden="true" />
          </button>
        </div>
        <div class="collection-body">
          <label class="search">
            <i class="ri-search-line" aria-hidden="true" />
            <input v-model="filter" type="search" aria-label="搜索已保存的请求" placeholder="搜索请求" autocomplete="off" />
          </label>
          <div v-if="!visibleRequests.length" class="placeholder">
            <i :class="filter ? 'ri-search-line' : 'ri-folder-open-line'" aria-hidden="true" />
            {{ filter ? '没有匹配的请求' : '暂无已保存的请求' }}
          </div>
          <ul v-else class="records">
            <li v-for="item in visibleRequests" :key="item.id" :class="{ selected: selectedId === item.id }">
              <button type="button" class="record" :title="item.draft.name" :aria-pressed="selectedId === item.id" @click="openRequest(item)">
                <span class="request-verb" :data-method="item.draft.method">{{ item.draft.method }}</span>
                <span class="record-name">{{ item.draft.name }}</span>
              </button>
              <NPopconfirm :to="compact ? '#request-collection' : undefined" positive-text="删除" negative-text="取消"
                :positive-button-props="{ type: 'error' }" @positive-click="removeRequest(item.id)">
                <template #trigger>
                  <button type="button" class="icon danger" title="删除请求" :aria-label="'删除请求 ' + item.draft.name">
                    <i class="ri-delete-bin-6-line" aria-hidden="true" />
                  </button>
                </template>
                {{ selectedId === item.id && dirty ? '删除此请求并放弃未保存的更改？' : '确定删除这条请求记录？' }}
              </NPopconfirm>
            </li>
          </ul>
          <div class="local-note"><i class="ri-database-2-line" aria-hidden="true" /> 请求在本机明文保存</div>
        </div>
      </aside>
    </Teleport>

    <div class="workspace">
      <div class="toolbar">
        <label class="request-name">
          <i class="ri-file-edit-line" aria-hidden="true" />
          <input v-model="draft.name" aria-label="请求名称" placeholder="未命名请求" maxlength="120" autocomplete="off" />
        </label>
        <span v-if="dirty" class="dirty" role="status">未保存</span>
        <button v-if="compact" type="button" class="icon" title="新建请求" aria-label="新建请求" @click="openRequest()">
          <i class="ri-add-line" aria-hidden="true" />
        </button>
        <button v-if="selectedId" type="button" class="icon" title="另存为副本" aria-label="另存为副本" @click="save(true)">
          <i class="ri-file-copy-2-line" aria-hidden="true" />
        </button>
        <button type="button" class="command" :disabled="!!selectedId && !dirty" @click="save()">
          <i :class="selectedId && !dirty ? 'ri-check-line' : 'ri-save-line'" aria-hidden="true" />
          {{ selectedId && !dirty ? '已保存' : '保存' }}
        </button>
      </div>
      <div v-if="storageError" class="tool-error" role="alert">{{ storageError }}</div>
      <div class="address-bar">
        <div class="endpoint">
          <NSelect v-model:value="draft.method" class="method-picker" aria-label="请求方法" :options="methodOptions"
            :bordered="false" :consistent-menu-width="false" :menu-props="{ style: { minWidth: '132px' } }"
            :theme-overrides="{ peers: { InternalSelection: { color: 'transparent', colorActive: 'transparent', heightMedium: '40px' } } }" />
          <input ref="address" v-model="draft.url" type="url" aria-label="请求地址" placeholder="https://api.test"
            spellcheck="false" autocapitalize="off" autocomplete="off" @input="params = readParams(($event.target as HTMLInputElement).value)"
            @keydown.enter.exact.prevent="send" />
        </div>
        <label class="request-timeout" :class="{ invalid: timeoutIssue }" title="请求超时时间（秒）">
          <i class="ri-time-line" aria-hidden="true" />超时
          <input ref="timeoutInput" v-model.number="draft.timeoutSeconds" type="number" inputmode="decimal"
            min="0.001" :max="maxTimeoutSeconds" step="any" required aria-label="请求超时时间（秒）"
            :aria-invalid="!!timeoutIssue" :disabled="!!controller" @keydown.enter.exact.prevent="send" />
          秒
        </label>
        <button v-if="controller" type="button" class="primary-button cancel" @click="controller.abort()">
          <i class="ri-stop-circle-line" aria-hidden="true" />取消
        </button>
        <button v-else type="button" class="primary-button" @click="send">
          <i class="ri-send-plane-2-line" aria-hidden="true" />发送
        </button>
      </div>
      <p v-if="inputError" class="tool-error" role="alert">{{ inputError }}</p>

      <div class="panes">
        <section class="pane" aria-label="请求">
          <div class="tabs">
            <button v-if="bodyAllowed" type="button" :aria-pressed="requestTab === 'body'" @click="requestTab = 'body'">请求体</button>
            <button type="button" :aria-pressed="requestTab === 'params'" @click="requestTab = 'params'">
              查询参数 <small v-if="fieldCount(params)">{{ fieldCount(params) }}</small>
            </button>
            <button type="button" :aria-pressed="requestTab === 'headers'" @click="requestTab = 'headers'">
              请求头 <small v-if="fieldCount(draft.headers)">{{ fieldCount(draft.headers) }}</small>
            </button>
          </div>
          <div class="pane-content request-content">
            <div v-if="requestTab === 'body'" class="view-mode body-mode" role="group" aria-label="请求体格式">
              <button v-for="mode in bodyModes" :key="mode.value" type="button" :aria-pressed="draft.bodyType === mode.value"
                :title="mode.title" @click="draft.bodyType = mode.value">
                {{ mode.label }}
              </button>
            </div>
            <JsonRequestEditor v-show="requestTab === 'body' && draft.bodyType === 'json'" :key="editorKey" v-model="draft.body" />
            <div v-if="requestTab !== 'body' || formContentType" ref="fieldList" :key="requestTab + draft.bodyType" class="fields" :class="{ 'form-fields': editingMultipart }">
              <div v-if="requestTab === 'body'" class="form-head" aria-hidden="true">
                <span>参数名</span><span v-if="editingMultipart">类型</span><span>参数值</span>
              </div>
              <div v-for="(row, index) in rows" :key="index" class="pair">
                <input v-model="row.key" :aria-label="fieldName + '名 ' + (index + 1)" :placeholder="requestTab === 'body' ? '参数名' : fieldName + '名'"
                  spellcheck="false" autocomplete="off" autocapitalize="off" @input="updateQuery" />
                <NSelect v-if="'type' in row" class="parameter-type" :aria-label="'参数类型 ' + (index + 1)"
                  :value="row.type" :options="parameterTypes" :bordered="false" :consistent-menu-width="false"
                  :menu-props="{ style: { minWidth: '100px' } }"
                  :theme-overrides="{ peers: { InternalSelection: { color: 'transparent', colorActive: 'transparent', heightMedium: '37px', fontSizeMedium: '14px' } } }"
                  @update:value="type => draft.form[index] = changeFormType(row, type)" />
                <label v-if="'type' in row && row.type === 'file'" class="file-picker" :title="row.file?.name || '选择文件'">
                  <i :class="row.file ? 'ri-file-line' : 'ri-upload-2-line'" aria-hidden="true" />
                  <span>{{ row.file?.name || '选择文件' }}</span>
                  <small v-if="row.file">{{ bytesLabel(row.file.size) }}</small>
                  <input type="file" multiple :aria-label="'选择附件 ' + (index + 1)" @change="pickFiles(index, $event)" />
                </label>
                <input v-else-if="requestTab === 'headers' && formContentType && row.key.trim().toLowerCase() === 'content-type'"
                  :value="formContentType" readonly title="根据请求体格式自动设置" :aria-label="'请求头值 ' + (index + 1)" />
                <input v-else v-model="row.value" :aria-label="fieldName + '值 ' + (index + 1)" :placeholder="requestTab === 'body' ? '参数值' : fieldName + '值'"
                  spellcheck="false" autocomplete="off" autocapitalize="off" @input="updateQuery" />
                <button type="button" class="icon danger" :aria-label="'删除' + fieldName + ' ' + (index + 1)" :title="'删除' + fieldName" @click="removeField(index)">
                  <i class="ri-close-line" aria-hidden="true" />
                </button>
              </div>
              <button type="button" class="command" @click="addField">
                <i class="ri-add-line" aria-hidden="true" />添加{{ requestTab === 'headers' ? '请求头' : '参数' }}
              </button>
            </div>
          </div>
          <div class="status-bar">
            <template v-if="requestTab === 'body' && formContentType">
              <template v-if="editingMultipart && fileCount"><i class="ri-attachment-2" aria-hidden="true" /> {{ fileCount }} 个附件</template>
              <template v-else>{{ rows.filter(row => row.key.trim()).length }} 项参数</template>
            </template>
            <template v-else-if="requestTab === 'body'">
              <i class="ri-braces-line" aria-hidden="true" /> {{ defaultContentType ? 'application/json' : 'JSON' }}
              <div class="actions">
                <button type="button" class="icon" title="格式化 JSON" aria-label="格式化 JSON" :disabled="!draft.body.trim()" @click="formatBody">
                  <i class="ri-indent-increase" aria-hidden="true" />
                </button>
                <button type="button" class="icon" title="清空请求体" aria-label="清空请求体" :disabled="!draft.body" @click="draft.body = ''">
                  <i class="ri-eraser-line" aria-hidden="true" />
                </button>
              </div>
            </template>
            <template v-else>{{ fieldCount(fields) }} 项{{ fieldName }}</template>
            <span v-if="formContentType" class="content-type" :title="formContentType">{{ formContentType }}</span>
            <span v-else-if="requestTab !== 'body' && defaultContentType" class="content-type">application/json</span>
          </div>
        </section>

        <section ref="responsePane" class="pane" aria-label="响应" :aria-busy="!!controller">
          <div class="tabs">
            <button type="button" :aria-pressed="responseTab === 'body'" @click="responseTab = 'body'">响应体</button>
            <button type="button" :aria-pressed="responseTab === 'headers'" @click="responseTab = 'headers'">
              响应头 <small v-if="response">{{ response.headers.length }}</small>
            </button>
            <div class="actions">
              <div v-if="responseTab === 'body' && response?.formatted" class="view-mode" role="group" aria-label="响应格式">
                <button type="button" :aria-pressed="!rawView" @click="rawView = false">格式化</button>
                <button type="button" :aria-pressed="rawView" @click="rawView = true">原始</button>
              </div>
              <button type="button" class="icon" title="复制响应" aria-label="复制响应" :disabled="!responseText" @click="copy(responseText)">
                <i :class="labels.default === '已复制' ? 'ri-check-line' : 'ri-file-copy-line'" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div class="pane-content">
            <div v-if="!response" class="placeholder" :class="{ failed: sendError }" role="status">
              <i :class="controller ? 'ri-loader-4-line' : sendError ? 'ri-error-warning-line' : 'ri-inbox-2-line'" aria-hidden="true" />
              {{ controller ? '正在发送…' : sendError || '等待响应' }}
            </div>
            <dl v-else-if="responseTab === 'headers' && response.headers.length" class="response-headers">
              <template v-for="[key, value] in response.headers" :key="key"><dt>{{ key }}</dt><dd>{{ value }}</dd></template>
            </dl>
            <JsonRequestEditor v-else-if="responseText" :key="String(rawView)" :model-value="responseText" readonly :plain="rawView || !response.formatted" />
            <div v-else class="placeholder">{{ responseTab === 'body' ? '响应体为空' : '没有可见的响应头' }}</div>
          </div>
          <div v-if="response || labels.default" class="status-bar" role="status">
            <template v-if="labels.default">{{ labels.default }}</template>
            <template v-else-if="response">
              <strong :class="response.ok ? 'success' : 'failed'">{{ response.status }} {{ response.statusText }}</strong>
              <span>{{ response.elapsed }} ms</span>
              <span>{{ bytesLabel(response.bytes) }}</span>
            </template>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.request-client {
  --pane-height: clamp(320px, calc(100dvh - 510px), 580px);
  --green: #18785d;
  --amber: #a45b0e;
  --red: #bb4343;
  display: grid;
  grid-template-columns: clamp(226px, 19%, 282px) minmax(0, 1fr);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  overflow: clip;
  color: var(--text-secondary);
  font-size: 14px;
  background: var(--bg-card);
}
html.dark .request-client { --green: #79d5b6; --amber: #f2b971; --red: #fa9292; }
.request-client :where(input, button:not(.primary-button, .n-button)) { min-width: 0; border: 0; padding: 0; background: none; color: inherit; }
.request-client button:focus-visible { outline-offset: -2px; }
.request-client input::placeholder { color: var(--text-muted); }
.request-client i { font-size: 17px; line-height: 1; }
.request-client :is(.toolbar, .tabs, .status-bar, .address-bar, .actions, label, .endpoint, h2, button:where(:not(.n-button)), .local-note) {
  display: flex; align-items: center; gap: 6px;
}
.request-client .toolbar { height: 54px; padding: 0 16px; border-bottom: 1px solid var(--border-color); }
.request-client .toolbar h2 { font-size: 15px; letter-spacing: 0; color: var(--text-main); }
.toolbar h2 span, .tabs small { font-size: 12px; font-weight: 500; color: var(--text-muted); }
.request-client button { justify-content: center; white-space: nowrap; border-radius: 5px; }
.request-client .command { padding: 5px 8px; color: var(--accent); font-weight: 550; }
.request-client .icon { width: 30px; height: 30px; flex: none; color: var(--text-secondary); }
.request-client :is(.icon, .command):not(:disabled):hover { background: var(--accent-soft); color: var(--accent-hover); }
.request-client .icon.danger:hover { color: var(--red); }
.request-client button:disabled { opacity: .48; }
.request-client .failed { color: var(--red); }
.request-client .success { color: var(--green); }
.request-client .placeholder {
  display: flex; height: 100%; align-items: center; justify-content: center; flex-direction: column;
  gap: 10px; padding: 24px; text-align: center; overflow-wrap: anywhere;
}
.placeholder:not(.failed) { color: var(--text-muted); }
.request-client .placeholder i { font-size: 32px; opacity: .75; }
.collection { background: var(--bg-soft); border-right: 1px solid var(--border-color); display: flex; flex-direction: column; min-width: 0; }
.collection .toolbar { padding-right: 8px; }
.collection h2 { margin-right: auto; }
.request-client button.collection-toggle { display: none; }
.request-drawer {
  position: fixed; inset: 0 0 0 auto; width: min(360px, 88vw); height: 100dvh;
  max-width: none; max-height: none; margin: 0; padding: 0; overflow: hidden;
  border: 0; border-left: 1px solid var(--border-color); background: var(--bg-body); color: var(--text-main);
  box-shadow: -10px 0 40px #0002; transform: translateX(100%); opacity: 0;
  transition: opacity .25s ease, transform .25s ease, display .25s allow-discrete, overlay .25s allow-discrete;
}
.request-drawer[open] { transform: none; opacity: 1; }
.request-drawer::backdrop { background: #0006; backdrop-filter: blur(2px); }
@starting-style { .request-drawer[open] { opacity: 0; transform: translateX(100%); } }
:global(html:has(.request-drawer[open])) { overflow: hidden; }
.request-drawer .collection { height: 100%; background: var(--bg-body); border-right: 0; }
.request-drawer .collection .toolbar { height: auto; padding: max(16px, env(safe-area-inset-top)) 12px 16px 18px; }
.request-drawer .collection h2 { font-size: 18px; }
.request-drawer .collection .icon { width: 36px; height: 36px; }
.request-drawer .close-drawer i { font-size: 23px; }
.request-drawer .search { height: 40px; margin: 16px; background: var(--bg-soft); }
.request-drawer .records { overscroll-behavior: contain; padding: 0 12px 12px; }
.request-drawer .record { padding-block: 13px; font-size: 15px; }
.request-drawer .local-note { padding-bottom: max(10px, env(safe-area-inset-bottom)); }
.collection-body { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.collection .placeholder { flex: 1; font-size: 13px; padding: 12px; }
.search { margin: 20px 14px 12px; padding: 0 10px; height: 36px; border: 1px solid var(--border-color); border-radius: 6px; background: var(--bg-body); }
.search i { color: var(--text-muted); }
.search input, .request-name input { width: 100%; }
.search:focus-within, .endpoint:has(> input:focus) { border-color: var(--accent); }
.records { flex: 1 1 0; overflow-y: auto; margin: 0; padding: 0 8px; list-style: none; }
.records li { display: flex; align-items: center; padding-right: 4px; border-radius: 5px; }
.records li:hover { background: var(--bg-body); }
.records .selected { color: var(--text-main); background: var(--accent-soft); }
.records .record { flex: 1; padding: 10px 6px; text-align: left; justify-content: flex-start; }
.record-name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.records .request-verb { min-width: 52px; font-size: 12px; }
.records .danger { color: var(--text-muted); }
.local-note, .status-bar { min-height: 38px; padding: 6px 16px; font-size: 12px; border-top: 1px solid var(--border-color); color: var(--text-muted); }
.local-note i, .status-bar i { font-size: 15px; }
.request-name { min-width: 0; flex: 1; color: var(--text-main); font-size: 15px; font-weight: 550; }
.request-name input { height: 34px; }
.request-name i { color: var(--accent); }
.request-name:focus-within { box-shadow: inset 0 -1px var(--accent); }
.dirty { font-size: 12px; color: var(--amber); }
.toolbar .command:disabled { color: var(--green); opacity: 1; }
.workspace .tool-error { margin: 8px 16px; }
.workspace .address-bar { padding: 16px 18px 10px; gap: 10px; }
.endpoint { min-width: 0; flex: 1; border: 1px solid var(--border-color); border-radius: 6px; height: 42px; }
:global(.request-verb) { color: var(--accent); font: 700 14px/1.5 Consolas, monospace; }
:global(.request-verb[data-method="GET"]) { color: light-dark(#18785d, #79d5b6); }
:global(.request-verb[data-method="POST"]) { color: light-dark(#a45b0e, #f2b971); }
:global(.request-verb[data-method="DELETE"]) { color: light-dark(#bb4343, #fa9292); }
:global(.request-verb[data-method="PATCH"]) { color: light-dark(#7754a5, #cfa7ff); }
.endpoint .method-picker { flex: none; width: 108px; border-right: 1px solid var(--border-color); border-radius: 5px 0 0 5px; background: var(--bg-soft); }
.request-client :deep(.n-base-selection-label:focus) { outline: none; }
.endpoint .method-picker:hover, .endpoint .method-picker:focus-within { background: var(--accent-soft); }
.endpoint input { flex: 1; padding: 0 8px; color: var(--text-main); height: 100%; }
.request-timeout { flex: none; height: 42px; padding: 0 10px; white-space: nowrap; border: 1px solid var(--border-color); border-radius: 6px; cursor: text; }
.request-timeout i { color: var(--text-muted); }
.request-timeout input { width: 8ch; height: 100%; text-align: center; color: var(--text-main); font-variant-numeric: tabular-nums; appearance: textfield; }
.request-timeout input::-webkit-inner-spin-button, .request-timeout input::-webkit-outer-spin-button { appearance: none; margin: 0; }
.request-timeout:focus-within { border-color: var(--accent); }
.request-timeout.invalid { border-color: var(--red); }
.request-timeout:has(input:disabled) { opacity: .65; cursor: default; }
.address-bar .primary-button { width: 96px; min-height: 42px; padding: 0; }
.address-bar .cancel { background: var(--red); border-color: var(--red); }
.panes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.pane { min-width: 0; display: flex; flex-direction: column; }
.pane + .pane { border-left: 1px solid var(--border-color); }
.pane .tabs { gap: 18px; padding: 0 14px 0 18px; height: 46px; border-bottom: 1px solid var(--border-color); }
.tabs > button { height: 100%; border-radius: 0; }
.tabs > button[aria-pressed="true"] { color: var(--accent); box-shadow: inset 0 -2px var(--accent); font-weight: 600; }
.tabs > button:hover { color: var(--accent-hover); }
.tabs .actions, .status-bar .actions { margin-left: auto; gap: 2px; }
.view-mode { display: flex; padding: 2px; margin-right: 4px; background: var(--bg-soft); border-radius: 5px; font-size: 12px; }
.view-mode button { padding: 2px 6px; border-radius: 4px; }
.view-mode button[aria-pressed="true"] { color: var(--accent-hover); background: var(--bg-card); box-shadow: 0 1px 3px #0001; }
.pane-content { height: var(--pane-height); overflow: auto; min-width: 0; }
.pane + .pane .pane-content { flex-grow: 1; }
.request-content { display: flex; flex-direction: column; overflow: hidden; }
.request-content .request-editor { flex: 1; min-height: 0; border-top: 1px solid var(--border-color); }
.request-content .fields { overflow: auto; }
.body-mode { align-self: flex-start; margin: 10px 14px; flex: none; }
.body-mode button { padding: 4px 10px; }
.body-mode ~ .fields { padding-top: 0; }
.body-mode button:hover { color: var(--accent-hover); }
.pane .status-bar { background: var(--bg-soft); flex-wrap: wrap; padding-block: 3px; }
.status-bar .content-type { margin-left: auto; overflow-wrap: anywhere; }
.status-bar span + span, .status-bar strong + span { margin-left: 8px; }
.status-bar strong { overflow-wrap: anywhere; }
.fields { padding: 14px; }
.pair, .form-head { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) 30px; align-items: center; gap: 6px; margin-bottom: 8px; }
.form-fields { container-type: inline-size; }
.form-fields .form-head, .form-fields .pair { grid-template-columns: minmax(0, 2fr) 84px minmax(0, 3fr) 30px; }
.form-head { margin-bottom: 7px; color: var(--text-muted); font-size: 13px; }
.form-head span { padding-left: 8px; }
.parameter-type { min-width: 0; border: 1px solid var(--border-color); border-radius: 5px; background: var(--bg-soft); }
.parameter-type:hover, .parameter-type:focus-within { border-color: var(--accent); background: var(--accent-soft); }
.parameter-type :deep(.n-base-selection-input) { padding-inline: 8px 22px; }
.parameter-type :deep(.n-base-suffix) { right: 6px; }
.pair > input, .file-picker { padding: 7px 8px; border: 1px solid var(--border-color); border-radius: 5px; }
.pair > input:focus, .file-picker:focus-within, .file-picker:hover { border-color: var(--accent); }
.pair > input[readonly] { color: var(--text-muted); background: var(--bg-soft); }
.file-picker { position: relative; min-width: 0; color: var(--accent); border-style: dashed; background: var(--bg-soft); }
.file-picker span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.file-picker small { margin-left: auto; color: var(--text-muted); white-space: nowrap; }
.file-picker input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
.file-picker input::file-selector-button { cursor: pointer; }
@container (max-width: 370px) {
  .form-fields .form-head, .form-fields .pair { grid-template-columns: minmax(0, 2fr) 66px minmax(0, 3fr) 26px; gap: 4px; }
  .form-fields .pair .icon { width: 26px; }
  .form-fields .file-picker { gap: 3px; padding-inline: 5px; font-size: 13px; }
  .file-picker small { display: none; }
}
@container (max-width: 250px) {
  .form-fields .file-picker i { display: none; }
  .form-fields .pair > input { padding-inline: 4px; font-size: 13px; }
}
.response-headers { margin: 0; padding: 6px 16px; display: grid; grid-template-columns: 2fr 3fr; font: 13px/1.6 Consolas, monospace; }
.response-headers > * { min-width: 0; overflow-wrap: anywhere; margin: 0; padding: 10px 6px; border-bottom: 1px solid var(--border-color); }
.response-headers dt { color: var(--accent); }
.ri-loader-4-line { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 1100px) {
  .request-client { grid-template-columns: minmax(0, 1fr); }
  .request-client > .collection { display: none; }
  .workspace { --toolbar-height: 54px; }
  .workspace > .toolbar, .workspace > .address-bar { position: sticky; top: var(--header-height); z-index: 20; background: var(--bg-card); }
  .workspace > .address-bar { top: calc(var(--header-height) + var(--toolbar-height)); }
  .request-client button.collection-toggle {
    display: grid; place-items: center; position: fixed; right: 15px;
    bottom: calc(90px + env(safe-area-inset-bottom, 0px)); z-index: 90;
    width: 44px; height: 44px; padding: 0; border: 1px solid var(--border-color); border-radius: 50%;
    background: var(--bg-body); color: var(--accent); box-shadow: 0 4px 16px #0001;
  }
  .request-client button.collection-toggle:hover { border-color: var(--accent); }
  .collection-toggle i { font-size: 23px; }
  .pane + .pane .tabs, .pane .status-bar { padding-right: 44px; }
}
@media (max-width: 780px) {
  .request-client { --pane-height: clamp(200px, calc(50svh - 180px), 320px); }
  .panes { grid-template-columns: minmax(0, 1fr); }
  .pane + .pane { border-left: 0; border-top: 1px solid var(--border-color); }
  .workspace { --toolbar-height: 50px; }
  .workspace .toolbar { height: var(--toolbar-height); padding-inline: 8px 6px; }
  .pane .tabs { gap: 14px; padding: 0 10px 0 12px; }
  .workspace .address-bar { padding: 12px 10px 6px; gap: 6px; }
  .address-bar .primary-button { width: 74px; gap: 4px; font-size: 14px; }
  .endpoint .method-picker { width: 90px; }
  .method-picker :deep(.n-base-selection-input) { padding-inline: 8px 23px; }
  .method-picker :deep(.n-base-suffix) { right: 5px; }
  .method-picker :deep(.request-verb) { font-size: 13px; }
  .endpoint input { padding: 0 4px; }
  .fields { padding: 10px; }
  .body-mode { margin: 8px 10px; }
  .dirty { display: none; }
}
@media (max-width: 600px) {
  .workspace .address-bar { flex-wrap: wrap; }
  .address-bar .endpoint { flex-basis: 100%; }
  .request-timeout { height: 38px; }
  .request-timeout input { font-size: 16px; }
  .address-bar .primary-button { flex: 1; min-height: 38px; }
}
@media (max-width: 410px) {
  .pane .tabs { gap: 9px; padding-inline: 9px 5px; font-size: 13px; }
  .tabs > button { gap: 2px; }
  .actions .view-mode button { padding: 3px; }
  .actions .view-mode { margin: 0; }
  .body-mode button { padding-inline: 8px; }
}
@media (max-width: 360px) {
  .request-timeout { padding-inline: 8px; }
  .request-timeout i { display: none; }
  .request-timeout input { width: 6ch; }
  .body-mode { margin-inline: 6px; }
  .body-mode button { padding-inline: 4px; }
  .pane .tabs { gap: 6px; }
}
@media (max-width: 1100px) and (max-height: 580px) {
  .workspace > .toolbar, .workspace > .address-bar, .workspace .pane .tabs, .workspace .fields { padding-right: 44px; }
}
@media (max-width: 380px) and (max-height: 580px) {
  .tabs > button small { display: none; }
}
</style>
