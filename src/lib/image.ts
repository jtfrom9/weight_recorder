export interface BinaryImage {
  width: number
  height: number
  /** 1 = foreground (digit) pixel, 0 = background */
  data: Uint8Array
}

interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/**
 * Convert an RGBA frame to a binary image where digit pixels are 1.
 * Uses Otsu's threshold; polarity is normalized so that the minority
 * side (the digits) becomes foreground regardless of LCD polarity.
 */
export function binarize(image: RgbaImage): BinaryImage {
  const { width, height, data } = image
  const gray = new Uint8Array(width * height)
  const histogram = new Array<number>(256).fill(0)
  for (let i = 0; i < gray.length; i++) {
    const v = Math.round(
      0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2],
    )
    gray[i] = v
    histogram[v]++
  }

  const threshold = otsu(histogram, gray.length)

  let darkCount = 0
  for (let i = 0; i < gray.length; i++) if (gray[i] <= threshold) darkCount++
  const digitsAreDark = darkCount <= gray.length / 2

  const out = new Uint8Array(gray.length)
  for (let i = 0; i < gray.length; i++) {
    const isDark = gray[i] <= threshold
    out[i] = (digitsAreDark ? isDark : !isDark) ? 1 : 0
  }
  return { width, height, data: out }
}

function otsu(histogram: number[], total: number): number {
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * histogram[i]
  let sumBg = 0
  let weightBg = 0
  let maxVariance = 0
  let threshold = 128
  for (let t = 0; t < 256; t++) {
    weightBg += histogram[t]
    if (weightBg === 0) continue
    const weightFg = total - weightBg
    if (weightFg === 0) break
    sumBg += t * histogram[t]
    const meanBg = sumBg / weightBg
    const meanFg = (sum - sumBg) / weightFg
    const variance = weightBg * weightFg * (meanBg - meanFg) ** 2
    if (variance > maxVariance) {
      maxVariance = variance
      threshold = t
    }
  }
  return threshold
}

/** Render a binary image as black digits on white (for Tesseract / debug). */
export function toCanvas(img: BinaryImage): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')!
  const out = ctx.createImageData(img.width, img.height)
  for (let i = 0; i < img.data.length; i++) {
    const v = img.data[i] ? 0 : 255
    out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = v
    out.data[i * 4 + 3] = 255
  }
  ctx.putImageData(out, 0, 0)
  return canvas
}
