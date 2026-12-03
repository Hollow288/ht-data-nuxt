interface RotationOptions {
  outputType?: 'image/png' | 'image/jpeg' | 'image/webp'
  rejectAnimated?: boolean
}

/** Canvas 会把动图转成单帧，应用方向前先识别会丢失动画的输入。 */
async function isGifOrAnimated(file: File): Promise<boolean> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const decoder = new TextDecoder()
  const typeAt = (offset: number) => decoder.decode(bytes.subarray(offset, offset + 4))

  if (typeAt(0) === 'GIF8') return true
  if (typeAt(0) === 'RIFF' && typeAt(8) === 'WEBP' && typeAt(12) === 'VP8X') {
    return !!((bytes[20] ?? 0) & 0x02)
  }
  if (bytes[0] === 0x89 && typeAt(1) === 'PNG\r') {
    for (let offset = 8; offset + 12 <= bytes.length; offset += view.getUint32(offset) + 12) {
      const type = typeAt(offset + 4)
      if (type === 'acTL') return true
      if (type === 'IDAT') break
    }
  }
  return false
}

/** 将图片像素按顺时针方向旋转。默认输出 PNG。 */
export async function rotateImage(file: File, degrees: number, {
  outputType = 'image/png',
  rejectAnimated = false,
}: RotationOptions = {}): Promise<File> {
  const rotation = ((degrees % 360) + 360) % 360
  if (rotation === 0) return file
  if (![90, 180, 270].includes(rotation)) throw new Error('仅支持按 90° 调整图片方向')
  if (rejectAnimated && await isGifOrAnimated(file)) {
    throw new Error('GIF 或其他动图暂不支持应用旋转，请直接上传原图')
  }

  const sourceUrl = URL.createObjectURL(file)
  const image = new Image()
  let canvas: HTMLCanvasElement | null = null
  try {
    image.src = sourceUrl
    try {
      await image.decode()
    } catch {
      throw new Error('浏览器无法读取此图片，请先转换为 JPG 或 PNG 后再调整方向')
    }

    canvas = document.createElement('canvas')
    const swapSize = rotation === 90 || rotation === 270
    canvas.width = swapSize ? image.naturalHeight : image.naturalWidth
    canvas.height = swapSize ? image.naturalWidth : image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('当前浏览器不支持调整图片方向')

    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate(rotation * Math.PI / 180)
    context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas!.toBlob(result => {
        if (result) resolve(result)
        else reject(new Error('图片处理失败，请尝试较小的图片'))
      }, outputType)
    })
    const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png'
    const name = file.name.replace(/\.[^.]+$/, '') || 'image'
    return new File([blob], `${name}-rotated.${extension}`, { type: blob.type })
  } finally {
    URL.revokeObjectURL(sourceUrl)
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}
