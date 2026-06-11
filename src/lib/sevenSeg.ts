import type { BinaryImage } from './image'

// Bit order: a=1 b=2 c=4 d=8 e=16 f=32 g=64
const SEG_A = 1
const SEG_B = 2
const SEG_C = 4
const SEG_D = 8
const SEG_E = 16
const SEG_F = 32
const SEG_G = 64

const PATTERNS = new Map<number, string>([
  [SEG_A | SEG_B | SEG_C | SEG_D | SEG_E | SEG_F, '0'],
  [SEG_B | SEG_C, '1'],
  [SEG_A | SEG_B | SEG_D | SEG_E | SEG_G, '2'],
  [SEG_A | SEG_B | SEG_C | SEG_D | SEG_G, '3'],
  [SEG_B | SEG_C | SEG_F | SEG_G, '4'],
  [SEG_A | SEG_C | SEG_D | SEG_F | SEG_G, '5'],
  [SEG_A | SEG_C | SEG_D | SEG_E | SEG_F | SEG_G, '6'],
  [SEG_A | SEG_B | SEG_C, '7'],
  [SEG_A | SEG_B | SEG_C | SEG_D | SEG_E | SEG_F | SEG_G, '8'],
  [SEG_A | SEG_B | SEG_C | SEG_D | SEG_F | SEG_G, '9'],
])

// Sampling zone per segment, as fractions of the digit bounding box
// [x0, y0, x1, y1]
const ZONES: Array<[number, number, number, number, number]> = [
  [SEG_A, 0.25, 0.0, 0.75, 0.18],
  [SEG_B, 0.8, 0.15, 1.0, 0.42],
  [SEG_C, 0.8, 0.58, 1.0, 0.85],
  [SEG_D, 0.25, 0.82, 0.75, 1.0],
  [SEG_E, 0.0, 0.58, 0.2, 0.85],
  [SEG_F, 0.0, 0.15, 0.2, 0.42],
  [SEG_G, 0.25, 0.41, 0.75, 0.59],
]

const FILL_THRESHOLD = 0.4

interface Box {
  x0: number
  x1: number // exclusive
  y0: number
  y1: number // exclusive
}

/**
 * Decode a 7-segment display from a binarized image (digits = 1).
 * Returns the reading as a string (e.g. "65.4"), or null when the
 * image cannot be decoded unambiguously.
 */
export function decodeSevenSegment(img: BinaryImage): string | null {
  const boxes = findBoxes(img)
  if (boxes.length === 0) return null

  const maxH = Math.max(...boxes.map((b) => b.y1 - b.y0))
  const maxBottom = Math.max(...boxes.map((b) => b.y1))

  const parts: string[] = []
  for (const box of boxes) {
    const w = box.x1 - box.x0
    const h = box.y1 - box.y0

    if (h <= 0.35 * maxH && w <= 0.35 * maxH) {
      // Small blob: a decimal point if it sits on the baseline, noise otherwise
      if (box.y1 >= maxBottom - 0.25 * maxH) parts.push('.')
      continue
    }
    if (h < 0.6 * maxH) continue // partial junk, skip
    if (w / h < 0.45) {
      parts.push('1')
      continue
    }
    const digit = classifyDigit(img, box)
    if (digit === null) return null
    parts.push(digit)
  }

  // Strip leading/trailing dots (likely noise at the edges)
  while (parts[0] === '.') parts.shift()
  while (parts[parts.length - 1] === '.') parts.pop()

  const text = parts.join('')
  const digitCount = parts.filter((p) => p !== '.').length
  const dotCount = parts.filter((p) => p === '.').length
  if (digitCount === 0 || digitCount > 6 || dotCount > 1) return null
  if (text.includes('..')) return null
  return text
}

function classifyDigit(img: BinaryImage, box: Box): string | null {
  const w = box.x1 - box.x0
  const h = box.y1 - box.y0
  let mask = 0
  for (const [seg, fx0, fy0, fx1, fy1] of ZONES) {
    const x0 = box.x0 + Math.round(fx0 * w)
    const x1 = box.x0 + Math.round(fx1 * w)
    const y0 = box.y0 + Math.round(fy0 * h)
    const y1 = box.y0 + Math.round(fy1 * h)
    let on = 0
    let area = 0
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        area++
        if (img.data[y * img.width + x]) on++
      }
    }
    if (area > 0 && on / area >= FILL_THRESHOLD) mask |= seg
  }
  return PATTERNS.get(mask) ?? null
}

/** Split the image into per-character boxes via column projection. */
function findBoxes(img: BinaryImage): Box[] {
  const { width, height, data } = img
  const colCount = new Array<number>(width).fill(0)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]) colCount[x]++
    }
  }

  const noiseFloor = height * 0.02
  const boxes: Box[] = []
  let start = -1
  for (let x = 0; x <= width; x++) {
    const active = x < width && colCount[x] > noiseFloor
    if (active && start < 0) start = x
    if (!active && start >= 0) {
      const box = rowExtent(img, start, x)
      if (box) boxes.push(box)
      start = -1
    }
  }
  return boxes
}

function rowExtent(img: BinaryImage, x0: number, x1: number): Box | null {
  let y0 = -1
  let y1 = -1
  for (let y = 0; y < img.height; y++) {
    let count = 0
    for (let x = x0; x < x1; x++) {
      if (img.data[y * img.width + x]) count++
    }
    if (count > 0) {
      if (y0 < 0) y0 = y
      y1 = y + 1
    }
  }
  if (y0 < 0) return null
  return { x0, x1, y0, y1 }
}
