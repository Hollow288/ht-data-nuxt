export function stripBase64Prefix(raw: string) {
  const trimmed = raw.trim()
  const match = trimmed.match(/^data:[^,]*;base64,/i)
  return (match ? trimmed.slice(match[0].length) : trimmed).replace(/\s+/g, '')
}

export function encodeText(text: string) {
  const bytes = new TextEncoder().encode(text)
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += 0x8000) parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)))
  return btoa(parts.join(''))
}

function decodeBytes(raw: string) {
  const binary = atob(stripBase64Prefix(raw))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function decodeText(raw: string) {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(decodeBytes(raw))
}

function imageType(bytes: Uint8Array) {
  const header = String.fromCharCode(...bytes.subarray(0, 512))
  if (header.startsWith('\xff\xd8')) return 'image/jpeg'
  if (header.startsWith('GIF8')) return 'image/gif'
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'image/webp'
  if (header.startsWith('BM')) return 'image/bmp'
  if (header.startsWith('\x00\x00\x01\x00')) return 'image/x-icon'
  if (header.slice(4, 12) === 'ftypavif') return 'image/avif'
  if (/<svg[\s>]/i.test(header)) return 'image/svg+xml'
  return 'image/png'
}

export function decodeImage(raw: string) {
  const bytes = decodeBytes(raw)
  if (!bytes.length) throw new Error('图片数据为空')
  const mime = raw.trim().match(/^data:(image\/[\w.+-]+)[;,]/i)?.[1]?.toLowerCase() ?? imageType(bytes)
  const subtype = mime.slice(6)
  const extension = ({ jpeg: 'jpg', 'svg+xml': 'svg', 'x-icon': 'ico' } as Record<string, string>)[subtype] ?? subtype
  return new File([bytes], `image.${extension}`, { type: mime })
}
