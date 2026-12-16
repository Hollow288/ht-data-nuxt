import assert from 'node:assert/strict'
import test from 'node:test'
import { JsonFormatError } from '../app/utils/tools/json.ts'
import {
  buildRequest, changeFormType, createDraft, loadRequests, maxTimeoutSeconds, newFormField, readParams, readResponse,
  RequestBodyError, RequestHeaderError, requestKeyPrefix, timeoutError, writeParams
} from '../app/utils/tools/json-request.ts'

const url = 'https://example.test/items?name=one%20two&tag=a&tag=b'
const body = '{"id":9223372036854775807,"text":"{\\"nested\\":true}","price":23.00}'

test('timeouts support fractional seconds and reject invalid or overflowing browser timers', () => {
  for (const seconds of [0.001, 0.5, 1, 120, maxTimeoutSeconds]) assert.equal(timeoutError(seconds), '')
  for (const seconds of ['', '30', undefined, null, NaN, Infinity, -1, 0, 0.0001, maxTimeoutSeconds + 1]) {
    assert.ok(timeoutError(seconds))
  }
})

test('timeout belongs to the saved request and damaged timeout values fall back to 30 seconds', () => {
  assert.equal(createDraft().timeoutSeconds, 30)
  const draft = { ...createDraft(), url, timeoutSeconds: 12.5 }
  const storage = {
    length: 1, key: () => requestKeyPrefix + 'timer',
    getItem: () => JSON.stringify({ id: 'timer', updatedAt: 1, draft })
  }
  const restored = loadRequests(storage)[0].draft
  assert.equal(restored.timeoutSeconds, 12.5)
  const copy = createDraft(restored)
  copy.timeoutSeconds = 120
  assert.equal(restored.timeoutSeconds, 12.5)
  draft.timeoutSeconds = -1
  assert.equal(loadRequests(storage)[0].draft.timeoutSeconds, 30)
})

test('sends the original JSON and URL without implicit browser credentials', () => {
  const request = buildRequest({ ...createDraft(), url, body })
  assert.equal(request.url.href, url)
  assert.equal(request.options.method, 'POST')
  assert.equal(request.options.headers.get('content-type'), 'application/json')
  assert.equal(request.options.body, body)
  assert.equal(request.options.credentials, 'omit')
  assert.equal(request.options.referrerPolicy, 'no-referrer')
})

test('custom headers override the default and invalid requests fail before fetch', () => {
  const draft = { ...createDraft(), method: 'PATCH', url, body }
  draft.headers = [{ key: 'Content-type', value: 'application/merge-patch+json' }, { key: 'X-Test', value: '1' }]
  const { options } = buildRequest(draft)
  assert.equal(options.headers.get('content-type'), 'application/merge-patch+json')
  assert.equal(options.headers.get('x-test'), '1')
  for (const invalid of ['', 'relative', 'file:///test', 'https://', 'https://user@example.test']) {
    assert.throws(() => buildRequest({ ...draft, url: invalid }), /请求地址/)
  }
  assert.throws(() => buildRequest({ ...draft, body: '{"missing":}' }), JsonFormatError)
  for (const key of ['', 'invalid key']) {
    assert.throws(() => buildRequest({ ...draft, headers: [{ key, value: 'a' }] }), RequestHeaderError)
  }
})

test('GET, HEAD and empty request bodies do not trigger JSON validation or add a content type', () => {
  for (const method of ['GET', 'HEAD', 'DELETE']) {
    const { options } = buildRequest({ ...createDraft(), url, method, body: method === 'DELETE' ? ' ' : 'invalid' })
    assert.equal(options.body, undefined)
    assert.equal(options.headers.has('content-type'), false)
  }
})

test('URL-encoded forms preserve order, repeated names and empty values without changing URL parameters', async () => {
  const draft = {
    ...createDraft(), url, bodyType: 'urlencoded', body: 'unfinished JSON',
    headers: [{ key: 'Content-Type', value: 'application/json' }, { key: 'X-Test', value: 'ok' }],
    form: [{ type: 'file', key: 'untouched' }],
    urlencoded: [
      { key: '姓名', value: '张 三' }, { key: 'tag', value: 'a+b&c=d%' },
      { key: '', value: '' }, { key: 'tag', value: ' 中文 ' }, { key: 'empty', value: '' }
    ]
  }
  const { url: target, options } = buildRequest(draft)
  const request = new Request(target, options)
  assert.equal(request.url, url)
  assert.equal(request.headers.get('content-type'), 'application/x-www-form-urlencoded')
  assert.equal(request.headers.get('x-test'), 'ok')
  assert.equal(await request.text(), '%E5%A7%93%E5%90%8D=%E5%BC%A0+%E4%B8%89&tag=a%2Bb%26c%3Dd%25&tag=+%E4%B8%AD%E6%96%87+&empty=')
  assert.equal(buildRequest({ ...draft, bodyType: 'json', body }).options.body, body)
})

test('URL-encoded forms validate missing keys but GET and HEAD skip the body and its headers', () => {
  const draft = { ...createDraft(), url, bodyType: 'urlencoded' }
  assert.throws(() => buildRequest(draft), RequestBodyError)
  draft.urlencoded.push({ key: ' ', value: 'missing key' })
  assert.throws(() => buildRequest(draft), /第 2 行/)
  for (const method of ['GET', 'HEAD']) {
    const { options } = buildRequest({ ...draft, method })
    assert.equal(options.body, undefined)
    assert.equal(options.headers.has('content-type'), false)
  }
})

test('saved URL-encoded fields are restored independently from multipart and editable drafts', () => {
  const draft = { ...createDraft(), url, bodyType: 'urlencoded', urlencoded: [{ key: 'mode', value: '中 文' }] }
  const copy = createDraft(draft)
  copy.urlencoded[0].value = 'changed'
  const storage = {
    length: 1, key: () => requestKeyPrefix + 'form',
    getItem: () => JSON.stringify({ id: 'form', updatedAt: 1, draft })
  }
  const restored = loadRequests(storage)[0].draft
  assert.equal(restored.bodyType, 'urlencoded')
  assert.equal(restored.urlencoded[0].value, '中 文')
  assert.equal(buildRequest(restored).options.body.toString(), 'mode=%E4%B8%AD+%E6%96%87')
  draft.urlencoded[0].value = null
  assert.deepEqual(loadRequests(storage), [])
})

test('multipart uses the browser boundary and keeps multiple attachments and text fields', async () => {
  const first = new File(['中文'], 'first.txt', { type: 'text/plain' })
  const second = new File([new Uint8Array([0, 1, 255])], 'second.bin')
  const draft = {
    ...createDraft(), url, body: 'unfinished JSON', bodyType: 'form',
    headers: [{ key: 'Content-Type', value: 'application/json' }, { key: 'X-Test', value: 'test' }],
    form: [
      { type: 'file', key: 'files', file: first },
      { type: 'file', key: 'files', file: second },
      { type: 'text', key: 'category', value: '  中文  ' }
    ]
  }
  const { options } = buildRequest(draft)
  assert.ok(options.body instanceof FormData)
  assert.equal(options.headers.has('content-type'), false)
  assert.equal(options.headers.get('x-test'), 'test')
  const request = new Request(url, options)
  assert.match(request.headers.get('content-type'), /^multipart\/form-data; boundary=/)
  const form = await request.formData()
  assert.equal(form.get('category'), '  中文  ')
  const files = form.getAll('files')
  assert.deepEqual(files.map(file => file.name), ['first.txt', 'second.bin'])
  assert.equal(await files[0].text(), '中文')
  assert.deepEqual(new Uint8Array(await files[1].arrayBuffer()), new Uint8Array([0, 1, 255]))
  assert.equal(buildRequest({ ...draft, body, bodyType: 'json' }).options.body, body)
})

test('multipart requires named fields and reselected files, except on GET and HEAD', () => {
  const draft = { ...createDraft(), url, bodyType: 'form' }
  for (const form of [[], draft.form, [{ type: 'file', key: 'files' }], [{ type: 'text', key: ' ', value: 'invalid' }]]) {
    assert.throws(() => buildRequest({ ...draft, form }), RequestBodyError)
  }
  for (const method of ['GET', 'HEAD']) {
    assert.equal(buildRequest({ ...draft, method }).options.body, undefined)
  }
})

test('switching a form parameter preserves its name and edits but only submits and saves the active type', () => {
  const draft = { ...createDraft(), url, bodyType: 'form' }
  assert.deepEqual(draft.form, [{ type: 'text', key: '', value: '' }])
  const text = { ...newFormField(), key: 'report', value: '文本内容' }
  const file = new File(['csv'], 'report.csv')
  const fileRow = changeFormType(text, 'file')
  fileRow.file = file
  draft.form = [fileRow]
  assert.deepEqual(buildRequest(draft).options.body.getAll('report'), [file])
  assert.deepEqual(createDraft(draft).form, [{ type: 'file', key: 'report' }])

  draft.form[0] = changeFormType(fileRow, 'text')
  assert.deepEqual(buildRequest(draft).options.body.getAll('report'), ['文本内容'])
  assert.deepEqual(createDraft(draft).form, [text])
  assert.equal(changeFormType(draft.form[0], 'file').file, file)
  assert.equal(changeFormType({ type: 'file', key: 'saved' }, 'text').value, '')
})

test('saved forms keep field configuration but exclude files, and old requests restore as JSON', () => {
  const draft = createDraft()
  draft.url = url
  draft.bodyType = 'form'
  draft.form = [
    { type: 'file', key: 'document', file: new File(['data'], 'sample.txt') },
    { type: 'text', key: 'name', value: '报告' }
  ]
  const saved = createDraft(draft)
  assert.deepEqual(saved.form, [{ type: 'file', key: 'document' }, { type: 'text', key: 'name', value: '报告' }])
  assert.equal(saved.bodyType, 'form')
  assert.equal(draft.form[0].file.name, 'sample.txt')
  const legacy = { name: '旧记录', method: 'PUT', url, headers: [], body }
  const storage = {
    length: 1, key: () => requestKeyPrefix + 'old',
    getItem: () => JSON.stringify({ id: 'old', updatedAt: 1, draft: legacy })
  }
  const restored = loadRequests(storage)[0].draft
  assert.equal(restored.bodyType, 'json')
  assert.equal(restored.timeoutSeconds, 30)
  assert.deepEqual(restored.urlencoded, [{ key: '', value: '' }])
  assert.equal(buildRequest(restored).options.body, body)
})

test('query fields keep duplicate keys, encoded data and fragments when edited', () => {
  const rows = readParams(url + '#part?unused=1')
  assert.deepEqual(rows, [{ key: 'name', value: 'one two' }, { key: 'tag', value: 'a' }, { key: 'tag', value: 'b' }])
  rows.push({ key: '城市', value: '北京+广州&?' }, { key: 'empty', value: '' })
  const changed = writeParams(url + '#part?unused=1', rows)
  assert.deepEqual(readParams(changed), rows)
  assert.equal(writeParams(changed, []), 'https://example.test/items#part?unused=1')
  assert.equal(writeParams('https://example.test', readParams('')), 'https://example.test')
})

test('responses expose HTTP status, headers, UTF-8 byte length, raw text and lossless JSON', async () => {
  const response = new Response(body, { status: 422, headers: { 'X-Message': 'example' } })
  const result = await readResponse(response, performance.now())
  assert.equal(result.ok, false)
  assert.equal(result.status, 422)
  assert.equal(new Map(result.headers).get('x-message'), 'example')
  assert.equal(result.raw, body)
  assert.match(result.formatted, /9223372036854775807/)
  assert.match(result.formatted, /23\.00/)
  assert.equal(JSON.parse(result.formatted).text, '{"nested":true}')
  const text = await readResponse(new Response('<p>中文</p>'), performance.now())
  assert.equal(text.formatted, undefined)
  assert.equal(text.raw, '<p>中文</p>')
  assert.equal(text.bytes, 13)
  const empty = await readResponse(new Response(null, { status: 204 }), performance.now())
  assert.equal(empty.bytes, 0)
  assert.equal(empty.raw, '')
})

test('saved drafts are isolated, sorted by recency and resilient to unrelated or damaged entries', () => {
  const draft = { ...createDraft(), url, body }
  const record = (id, updatedAt) => JSON.stringify({ id, updatedAt, draft })
  const entries = new Map([
    ['other', record('other', 3)],
    [requestKeyPrefix + 'a', record('a', 1)],
    [requestKeyPrefix + 'bad', '{'],
    [requestKeyPrefix + 'invalid', JSON.stringify({ id: 'invalid', updatedAt: 0, draft: { ...draft, headers: [null] } })],
    [requestKeyPrefix + 'b', record('b', 2)]
  ])
  const storage = { length: entries.size, key: i => [...entries.keys()][i], getItem: key => entries.get(key) }
  const loaded = loadRequests(storage)
  assert.deepEqual(loaded.map(item => item.id), ['b', 'a'])
  const copy = createDraft(loaded[0].draft)
  copy.headers[0].key = 'X-Example'
  assert.deepEqual(loaded[0].draft, draft)
})
