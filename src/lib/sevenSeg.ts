import { clearBorder, type BinaryImage } from './image'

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
export function decodeSevenSegment(input: BinaryImage): string | null {
  // Drop blobs touching the border (panel frame remnants, feet, shadows)
  const cleaned = clearBorder(input)
  // Restrict to the tallest horizontal band: the digit row. This skips
  // unit labels above and indicator icons below the digits.
  const band = selectRowBand(cleaned)
  if (!band) return null
  // Straighten italic 7-segment fonts so adjacent digits separate
  // cleanly in column space.
  const img = deslant(cropRows(cleaned, band.y0, band.y1))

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
  // A single bare digit is too easily produced by noise (any vertical
  // bar reads as "1"); real scale readings have at least two characters.
  if (digitCount === 1 && dotCount === 0) return null
  if (text.includes('..')) return null
  return text
}

interface RowBand {
  y0: number
  y1: number
}

/** Find the tallest contiguous band of rows containing foreground. */
function selectRowBand(img: BinaryImage): RowBand | null {
  const { width, height, data } = img
  const rowCount = new Array<number>(height).fill(0)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]) rowCount[y]++
    }
  }
  const noiseFloor = width * 0.01
  let best: RowBand | null = null
  let start = -1
  for (let y = 0; y <= height; y++) {
    const active = y < height && rowCount[y] > noiseFloor
    if (active && start < 0) start = y
    if (!active && start >= 0) {
      if (!best || y - start > best.y1 - best.y0) best = { y0: start, y1: y }
      start = -1
    }
  }
  return best
}

const SLOPES = [
  0, -0.05, 0.05, -0.1, 0.1, -0.15, 0.15, -0.2, 0.2, -0.25, 0.25, -0.3, 0.3,
  -0.35, 0.35,
]

/** Pick the horizontal shear that best separates characters into columns. */
function deslant(img: BinaryImage): BinaryImage {
  let best = img
  let bestScore = separationScore(img)
  for (const slope of SLOPES) {
    if (slope === 0) continue
    const sheared = shear(img, slope)
    const score = separationScore(sheared)
    if (score > bestScore) {
      bestScore = score
      best = sheared
    }
  }
  return best
}

/** Shift each row horizontally by slope*(rows below it) to undo a slant. */
function shear(img: BinaryImage, slope: number): BinaryImage {
  const { width, height } = img
  const extra = Math.ceil(Math.abs(slope) * height)
  const out = new Uint8Array((width + extra) * height)
  const base = slope > 0 ? 0 : extra
  for (let y = 0; y < height; y++) {
    const shift = base + Math.round(slope * (height - 1 - y))
    for (let x = 0; x < width; x++) {
      if (img.data[y * width + x]) out[y * (width + extra) + (x + shift)] = 1
    }
  }
  return { width: width + extra, height, data: out }
}

/** Number of blank columns between the leftmost and rightmost ink. */
function separationScore(img: BinaryImage): number {
  const { width, height, data } = img
  const colCount = new Array<number>(width).fill(0)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]) colCount[x]++
    }
  }
  const noiseFloor = height * 0.02
  let first = -1
  let last = -1
  for (let x = 0; x < width; x++) {
    if (colCount[x] > noiseFloor) {
      if (first < 0) first = x
      last = x
    }
  }
  if (first < 0) return 0
  let blank = 0
  for (let x = first; x <= last; x++) {
    if (colCount[x] <= noiseFloor) blank++
  }
  return blank
}

function cropRows(img: BinaryImage, y0: number, y1: number): BinaryImage {
  return {
    width: img.width,
    height: y1 - y0,
    data: img.data.subarray(y0 * img.width, y1 * img.width),
  }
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
      if (box) boxes.push(...splitWide(img, colCount, box))
      start = -1
    }
  }
  return boxes
}

// A single upright 7-segment digit is narrower than its height; a
// wider box means two digits fused by binarization blur.
const MAX_DIGIT_ASPECT = 0.8

/** Recursively split boxes too wide to be one digit at their weakest column. */
function splitWide(
  img: BinaryImage,
  colCount: number[],
  box: Box,
  depth = 0,
): Box[] {
  const w = box.x1 - box.x0
  const h = box.y1 - box.y0
  // Only full-height boxes can be fused digits; dots and icons are not
  if (h < img.height * 0.6) return [box]
  if (depth >= 3 || w / h <= MAX_DIGIT_ASPECT) return [box]

  let splitX = -1
  let min = Infinity
  const from = box.x0 + Math.round(w * 0.3)
  const to = box.x0 + Math.round(w * 0.7)
  for (let x = from; x <= to; x++) {
    if (colCount[x] < min) {
      min = colCount[x]
      splitX = x
    }
  }
  const left = trimmedBox(img, colCount, box.x0, splitX)
  const right = trimmedBox(img, colCount, splitX + 1, box.x1)
  return [
    ...(left ? splitWide(img, colCount, left, depth + 1) : []),
    ...(right ? splitWide(img, colCount, right, depth + 1) : []),
  ]
}

/**
 * Tighten a split product's x-range, dropping leftover bridge ink at
 * the edges (faint columns a digit stroke would exceed).
 */
function trimmedBox(
  img: BinaryImage,
  colCount: number[],
  x0: number,
  x1: number,
): Box | null {
  const floor = img.height * 0.08
  while (x0 < x1 && colCount[x0] <= floor) x0++
  while (x1 > x0 && colCount[x1 - 1] <= floor) x1--
  if (x0 >= x1) return null
  return rowExtent(img, x0, x1)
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
