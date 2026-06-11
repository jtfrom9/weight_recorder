export interface BinaryImage {
  width: number
  height: number
  /** 1 = foreground (digit) pixel, 0 = background */
  data: Uint8Array
}

export interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

export interface Box {
  x0: number
  y0: number
  x1: number // exclusive
  y1: number // exclusive
}

/**
 * Convert an RGBA frame to a binary image where digit pixels are 1.
 * Uses Otsu's threshold; polarity is normalized so that the minority
 * side (the digits) becomes foreground regardless of LCD polarity.
 *
 * `shrink` < 1 tightens the threshold toward the digit side, eroding
 * mid-gray blur pixels that would otherwise fuse adjacent digits.
 */
export function binarize(image: RgbaImage, shrink = 1): BinaryImage {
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

  const base = otsu(histogram, gray.length)

  let darkCount = 0
  for (let i = 0; i < gray.length; i++) if (gray[i] <= base) darkCount++
  const digitsAreDark = darkCount <= gray.length / 2

  const threshold = digitsAreDark
    ? base * shrink
    : 255 - (255 - base) * shrink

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

/** Threshold to a mask of bright pixels (1 = bright), without polarity logic. */
export function binarizeBright(image: RgbaImage): BinaryImage {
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
  const out = new Uint8Array(gray.length)
  for (let i = 0; i < gray.length; i++) out[i] = gray[i] > threshold ? 1 : 0
  return { width, height, data: out }
}

/** Extract a rectangular region of an RGBA image. */
export function cropRgba(image: RgbaImage, box: Box): RgbaImage {
  const w = box.x1 - box.x0
  const h = box.y1 - box.y0
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const srcOff = ((y + box.y0) * image.width + box.x0) * 4
    data.set(image.data.subarray(srcOff, srcOff + w * 4), y * w * 4)
  }
  return { width: w, height: h, data }
}

/** Remove foreground components that touch the image border. */
export function clearBorder(img: BinaryImage): BinaryImage {
  const { width, height } = img
  const data = Uint8Array.from(img.data)
  const stack: number[] = []
  const push = (i: number) => {
    if (data[i]) {
      data[i] = 0
      stack.push(i)
    }
  }
  for (let x = 0; x < width; x++) {
    push(x)
    push((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    push(y * width)
    push(y * width + width - 1)
  }
  while (stack.length > 0) {
    const i = stack.pop()!
    const x = i % width
    const y = (i - x) / width
    if (x > 0) push(i - 1)
    if (x < width - 1) push(i + 1)
    if (y > 0) push(i - width)
    if (y < height - 1) push(i + width)
  }
  return { width, height, data }
}

const MIN_PANEL_AREA_RATIO = 0.005
const MAX_PANEL_SPAN_RATIO = 0.95
const MAX_CANDIDATES = 6

/**
 * Find bright connected components that could be the scale's LCD panel.
 * Returns bounding boxes sorted by pixel count, largest first.
 */
export function findPanelCandidates(bright: BinaryImage): Box[] {
  const { width, height, data } = bright
  const visited = new Uint8Array(data.length)
  const candidates: Array<Box & { pixels: number }> = []
  const minArea = width * height * MIN_PANEL_AREA_RATIO

  for (let start = 0; start < data.length; start++) {
    if (!data[start] || visited[start]) continue
    let x0 = width
    let x1 = 0
    let y0 = height
    let y1 = 0
    let pixels = 0
    const stack = [start]
    visited[start] = 1
    while (stack.length > 0) {
      const i = stack.pop()!
      const x = i % width
      const y = (i - x) / width
      pixels++
      if (x < x0) x0 = x
      if (x + 1 > x1) x1 = x + 1
      if (y < y0) y0 = y
      if (y + 1 > y1) y1 = y + 1
      const tryPush = (j: number) => {
        if (data[j] && !visited[j]) {
          visited[j] = 1
          stack.push(j)
        }
      }
      if (x > 0) tryPush(i - 1)
      if (x < width - 1) tryPush(i + 1)
      if (y > 0) tryPush(i - width)
      if (y < height - 1) tryPush(i + width)
    }

    const w = x1 - x0
    const h = y1 - y0
    if (pixels < minArea) continue
    if (w > width * MAX_PANEL_SPAN_RATIO && h > height * MAX_PANEL_SPAN_RATIO)
      continue
    const aspect = w / h
    if (aspect < 0.25 || aspect > 6) continue
    candidates.push({ x0, y0, x1, y1, pixels })
  }

  candidates.sort((a, b) => b.pixels - a.pixels)
  return candidates.slice(0, MAX_CANDIDATES).map(({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 }))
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
