import { formatJson, validateJson } from './json.ts'

export const requestMethods = ['POST', 'GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const
export const urlEncodedContentType = 'application/x-www-form-urlencoded'
// Browser timers use a signed 32-bit delay in milliseconds.
export const maxTimeoutSeconds = 2_147_483_647 / 1000

export function timeoutError(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '请输入大于 0 的超时秒数。'
  if (seconds < 0.001) return '超时时间不能少于 0.001 秒。'
  if (seconds > maxTimeoutSeconds) return `超时时间不能超过 ${maxTimeoutSeconds} 秒。`
  return ''
}

export type RequestMethod = typeof requestMethods[number]
export interface RequestField {
  key: string
  value: string
}
// Switching a row's type keeps both inputs in memory. Only the active one is sent.
export type FormField =
  | { type: 'text', key: string, value: string, file?: File }
  | { type: 'file', key: string, file?: File, value?: string }
export interface RequestDraft {
  name: string
  method: RequestMethod
  url: string
  timeoutSeconds: number
  headers: RequestField[]
  body: string
  bodyType: 'json' | 'form' | 'urlencoded'
  form: FormField[]
  urlencoded: RequestField[]
}
export interface SavedRequest {
  id: string
  updatedAt: number
  draft: RequestDraft
}

export class RequestHeaderError extends Error {}
export class RequestBodyError extends Error {}

export function newFormField(): FormField {
  return { type: 'text', key: '', value: '' }
}

export function changeFormType(row: FormField, type: FormField['type']): FormField {
  return type === 'text' ? { ...row, type, value: row.value ?? '' } : { ...row, type }
}

// Restore legacy JSON records and copy only reusable fields, never local files.
export function createDraft(source?: RequestDraft): RequestDraft {
  return {
    name: source?.name ?? '',
    method: source?.method ?? 'POST',
    url: source?.url ?? '',
    timeoutSeconds: source && !timeoutError(source.timeoutSeconds) ? source.timeoutSeconds : 30,
    headers: source?.headers.map(({ key, value }) => ({ key, value })) ?? [{ key: '', value: '' }],
    body: source?.body ?? '',
    bodyType: source?.bodyType ?? 'json',
    urlencoded: source?.urlencoded?.map(({ key, value }) => ({ key, value })) ?? [{ key: '', value: '' }],
    form: source?.form?.map(row => row.type === 'file'
      ? { type: 'file', key: row.key }
      : { type: 'text', key: row.key, value: row.value }) ?? [newFormField()]
  }
}

export function allowsBody(method: RequestMethod) {
  return method !== 'GET' && method !== 'HEAD'
}

// Keep the URL as the source of truth. Only re-encode its query when editing the table.
export function readParams(url: string): RequestField[] {
  const [base = ''] = url.split('#', 1)
  const query = base.includes('?') ? base.slice(base.indexOf('?')) : ''
  const rows = Array.from(new URLSearchParams(query), ([key, value]) => ({ key, value }))
  return rows.length ? rows : [{ key: '', value: '' }]
}

export function writeParams(url: string, rows: RequestField[]) {
  const params = new URLSearchParams()
  for (const { key, value } of rows) {
    if (key || value) params.append(key, value)
  }
  const query = params.toString()
  const hash = url.indexOf('#')
  return url.split(/[?#]/)[0] + (query ? '?' + query : '') + (hash === -1 ? '' : url.slice(hash))
}

export function parseRequestUrl(input: string) {
  const url = input.trim()
  let parsed: URL
  try {
    if (!/^https?:\/\//i.test(url)) throw new TypeError()
    parsed = new URL(url)
  } catch {
    throw new Error('请输入完整的 HTTP 或 HTTPS 请求地址。')
  }
  if (parsed.username || parsed.password) throw new Error('请求地址中不能包含用户名或密码。')
  return parsed
}

function buildForm(rows: FormField[]) {
  const form = new FormData()
  rows.forEach((row, index) => {
    const key = row.key.trim()
    if (row.type === 'text' && !key && !row.value) return
    if (!key) throw new RequestBodyError(`请填写第 ${index + 1} 行的表单参数名。`)
    if (row.type === 'text') {
      form.append(key, row.value)
    } else {
      if (!row.file) throw new RequestBodyError(`请为第 ${index + 1} 行选择附件，或移除该行。`)
      form.append(key, row.file)
    }
  })
  if (form.keys().next().done) throw new RequestBodyError('请至少填写一个表单参数。')
  return form
}

function buildUrlEncoded(rows: RequestField[]) {
  const body = new URLSearchParams()
  rows.forEach(({ key, value }, index) => {
    if (!key.trim() && !value) return
    if (!key.trim()) throw new RequestBodyError(`请填写第 ${index + 1} 行的表单参数名。`)
    body.append(key, value)
  })
  if (body.keys().next().done) throw new RequestBodyError('请至少填写一个表单参数。')
  return body
}

export function buildRequest(draft: RequestDraft) {
  const url = parseRequestUrl(draft.url)
  const headers = new Headers()
  draft.headers.forEach(({ key, value }, index) => {
    if (!key.trim() && !value) return
    try {
      headers.append(key.trim(), value.trim())
    } catch {
      throw new RequestHeaderError(`第 ${index + 1} 行请求头无效，请检查名称和值。`)
    }
  })
  let body: RequestInit['body']
  if (allowsBody(draft.method)) {
    if (draft.bodyType === 'form') {
      // fetch generates the boundary together with the multipart payload.
      headers.delete('content-type')
      body = buildForm(draft.form)
    } else if (draft.bodyType === 'urlencoded') {
      headers.set('Content-Type', urlEncodedContentType)
      body = buildUrlEncoded(draft.urlencoded)
    } else if (draft.body.trim()) {
      body = draft.body.replace(/^\uFEFF/, '')
      validateJson(body)
      if (!headers.has('content-type')) headers.set('Content-Type', 'application/json')
    }
  }
  const options: RequestInit = {
    method: draft.method, headers, body,
    credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store'
  }
  return { url, options }
}

export async function readResponse(response: Response, startedAt: number) {
  const raw = await response.text()
  const elapsed = Math.round(performance.now() - startedAt)
  const bytes = new TextEncoder().encode(raw).length
  let formatted: string | undefined
  // Leave large responses and non-JSON payloads in the original text view.
  if (raw && bytes <= 1024 * 1024) {
    try {
      formatted = formatJson(raw, { expandNested: false }).text
    } catch {
      // Responses can also be plain text, HTML or invalid JSON.
    }
  }
  return {
    status: response.status, statusText: response.statusText, ok: response.ok,
    headers: Array.from(response.headers), raw, formatted, elapsed, bytes
  }
}

export const requestKeyPrefix = 'json-request:v1:'

function isFieldList(rows: RequestField[]) {
  return Array.isArray(rows) && rows.every(row => typeof row?.key === 'string' && typeof row.value === 'string')
}

function isDraft(draft: RequestDraft) {
  return typeof draft?.name === 'string' && typeof draft.url === 'string'
    && requestMethods.includes(draft.method) && typeof draft.body === 'string'
    && (draft.bodyType === undefined || ['json', 'form', 'urlencoded'].includes(draft.bodyType))
    && (draft.urlencoded === undefined || isFieldList(draft.urlencoded))
    && (draft.form === undefined || (Array.isArray(draft.form) && draft.form.every(row =>
      typeof row?.key === 'string' && (row.type === 'file' || (row.type === 'text' && typeof row.value === 'string')))))
    && isFieldList(draft.headers)
}

export function loadRequests(storage: Storage) {
  const records: SavedRequest[] = []
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)
    if (!key?.startsWith(requestKeyPrefix)) continue
    const raw = storage.getItem(key)
    if (!raw) continue
    try {
      const record = JSON.parse(raw) as SavedRequest
      if (typeof record?.id === 'string' && key === requestKeyPrefix + record.id
        && Number.isFinite(record.updatedAt) && isDraft(record.draft)) {
        records.push({ ...record, draft: createDraft(record.draft) })
      }
    } catch {
      // A damaged record should not hide the rest of the collection.
    }
  }
  return records.sort((a, b) => b.updatedAt - a.updatedAt)
}
