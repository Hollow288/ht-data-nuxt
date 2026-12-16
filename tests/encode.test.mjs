import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeImage, decodeText, encodeText } from '../app/utils/tools/base64.ts'
import { unicodeDecode, unicodeEncode } from '../app/utils/tools/text.ts'

test('Base64 preserves UTF-8 text, including whitespace, BOM and emoji', () => {
  for (const text of ['', ' \t\n', '\ufeff你好 🌍', '文字'.repeat(12000)]) {
    const encoded = encodeText(text)
    assert.equal(encoded, Buffer.from(text).toString('base64'))
    assert.equal(decodeText(encoded), text)
  }
  assert.equal(decodeText('data:text/plain;charset=utf-8;base64,5L2g\n5aW9'), '你好')
  assert.throws(() => decodeText('%%%'))
  assert.throws(() => decodeText('/w=='))
})

test('raw Base64 and image data URLs yield the same downloadable file', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
  for (const input of [png, 'data:image/png;base64,\n' + png]) {
    const file = decodeImage(input)
    assert.equal(file.type, 'image/png')
    assert.equal(file.name, 'image.png')
    assert.equal(Buffer.from(await file.arrayBuffer()).toString('base64'), png)
  }
  assert.throws(() => decodeImage('data:image/png;base64,'))
  assert.throws(() => decodeImage('!'))
})

test('image downloads retain the format when a MIME prefix is absent', () => {
  assert.equal(decodeImage('/9j/4AAQSkZJRg==').name, 'image.jpg')
  assert.equal(decodeImage('R0lGODlh').name, 'image.gif')
  assert.equal(decodeImage('UklGRiIAAABXRUJQ').name, 'image.webp')
  assert.equal(decodeImage(encodeText('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).name, 'image.svg')
})

test('Unicode conversion round-trips literal escape sequences and non-BMP characters', () => {
  const text = '你好 🌍\n\\u4f60 \\u{1f30d}'
  assert.equal(unicodeDecode(unicodeEncode(text)), text)
  assert.equal(unicodeDecode('\\u4f60\\u597d\\ud83c\\udf0d'), '你好🌍')
  assert.throws(() => unicodeDecode('\\u{110000}'), RangeError)
})
