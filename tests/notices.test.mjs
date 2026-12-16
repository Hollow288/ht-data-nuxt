import assert from 'node:assert/strict'
import test from 'node:test'
import { createPinia, disposePinia } from 'pinia'
import { useNoticeStore } from '../app/stores/notices.ts'

function setup(t) {
  const pinia = createPinia()
  t.after(() => disposePinia(pinia))
  return useNoticeStore(pinia)
}

test('a new message reopens the badge, newest first, without duplicating repeated errors', t => {
  const store = setup(t)
  store.show('error', 'OCR', '提交失败')
  store.show('warning', '图片', '文件过大')
  store.collapsed = true
  store.show('error', 'OCR', '提交失败')
  assert.equal(store.collapsed, false)
  assert.deepEqual(store.items.map(item => item.kind), ['error', 'warning'])
})

test('replacing and clearing a field notice leaves independent messages intact', t => {
  const store = setup(t)
  const first = store.show('error', 'JSON', '第 1 行')
  const other = store.show('success', '剪贴板', '已复制')
  const next = store.show('error', 'JSON', '第 2 行', first)
  store.dismiss(first)
  assert.deepEqual(store.items.map(item => item.id), [next, other])
  store.dismiss(next)
  assert.deepEqual(store.items.map(item => item.id), [other])
})

test('queues are bounded and isolated between app instances', t => {
  const store = setup(t)
  for (let i = 0; i < 10; i++) store.show('info', 'test', String(i))
  assert.equal(store.items.length, 8)
  assert.equal(store.items.at(-1).message, '2')
  assert.equal(setup(t).items.length, 0)
})
