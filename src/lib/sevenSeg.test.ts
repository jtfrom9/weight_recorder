import { describe, it, expect } from 'vitest'
import type { BinaryImage } from './image'
import { decodeSevenSegment } from './sevenSeg'

// Segment layout:  a=top b=top-right c=bottom-right d=bottom
//                  e=bottom-left f=top-left g=middle
const DIGIT_SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
}

const W = 40 // digit width
const H = 70 // digit height
const T = 8 // segment thickness
const GAP = 14 // spacing between characters
const PAD = 10 // margin around the whole image

/** Render text like "65.4" as a synthetic 7-segment binary image. */
function render(text: string): BinaryImage {
  const widths = [...text].map((ch) => (ch === '.' ? T : W))
  const width = PAD * 2 + widths.reduce((a, b) => a + b, 0) + GAP * (text.length - 1)
  const height = PAD * 2 + H
  const data = new Uint8Array(width * height)

  const fillRect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = Math.round(y0); y < Math.round(y1); y++)
      for (let x = Math.round(x0); x < Math.round(x1); x++)
        data[y * width + x] = 1
  }

  let cx = PAD
  for (const ch of text) {
    const oy = PAD
    if (ch === '.') {
      fillRect(cx, oy + H - T, cx + T, oy + H)
      cx += T + GAP
      continue
    }
    const segs = DIGIT_SEGMENTS[ch]
    if (segs.includes('a')) fillRect(cx + T, oy, cx + W - T, oy + T)
    if (segs.includes('b')) fillRect(cx + W - T, oy, cx + W, oy + H / 2)
    if (segs.includes('c')) fillRect(cx + W - T, oy + H / 2, cx + W, oy + H)
    if (segs.includes('d')) fillRect(cx + T, oy + H - T, cx + W - T, oy + H)
    if (segs.includes('e')) fillRect(cx, oy + H / 2, cx + T, oy + H)
    if (segs.includes('f')) fillRect(cx, oy, cx + T, oy + H / 2)
    if (segs.includes('g')) fillRect(cx + T, oy + H / 2 - T / 2, cx + W - T, oy + H / 2 + T / 2)
    cx += W + GAP
  }
  return { width, height, data }
}

/** Place `src` into a blank width×height image at (ox, oy). */
function compose(
  width: number,
  height: number,
  src: BinaryImage,
  ox: number,
  oy: number,
): BinaryImage {
  const data = new Uint8Array(width * height)
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++)
      if (src.data[y * src.width + x]) data[(y + oy) * width + (x + ox)] = 1
  return { width, height, data }
}

function fillRect(
  img: BinaryImage,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) img.data[y * img.width + x] = 1
}

describe('decodeSevenSegment', () => {
  it.each([...'0123456789'])('decodes digit %s (as "%s.5")', (d) => {
    expect(decodeSevenSegment(render(`${d}.5`))).toBe(`${d}.5`)
  })

  it('decodes a multi-digit reading', () => {
    expect(decodeSevenSegment(render('654'))).toBe('654')
  })

  it('decodes a reading with a decimal point', () => {
    expect(decodeSevenSegment(render('65.4'))).toBe('65.4')
    expect(decodeSevenSegment(render('188.8'))).toBe('188.8')
  })

  it('decodes readings containing 1 (narrow digit)', () => {
    expect(decodeSevenSegment(render('51.1'))).toBe('51.1')
  })

  it('returns null for an empty image', () => {
    const img: BinaryImage = { width: 100, height: 60, data: new Uint8Array(6000) }
    expect(decodeSevenSegment(img)).toBeNull()
  })

  it('returns null for an unrecognizable pattern', () => {
    // A "⌐" corner (top bar + full-height left bar) matches no digit
    const img: BinaryImage = { width: 60, height: 80, data: new Uint8Array(60 * 80) }
    for (let y = 10; y < 18; y++) for (let x = 10; x < 50; x++) img.data[y * 60 + x] = 1
    for (let y = 10; y < 70; y++) for (let x = 10; x < 16; x++) img.data[y * 60 + x] = 1
    expect(decodeSevenSegment(img)).toBeNull()
  })

  it('ignores small specks of noise', () => {
    const img = render('65')
    // a few isolated pixels far from the digits
    img.data[2 * img.width + 2] = 1
    img.data[3 * img.width + img.width - 3] = 1
    expect(decodeSevenSegment(img)).toBe('65')
  })

  it('rejects a single bare digit (too noise-prone)', () => {
    // Real scales always show at least two characters (e.g. "65.4", "8.2"),
    // and a lone vertical bar is indistinguishable from "1".
    expect(decodeSevenSegment(render('1'))).toBeNull()
    expect(decodeSevenSegment(render('8'))).toBeNull()
  })

  it('ignores blobs touching the image border (panel frame remnants)', () => {
    const digits = render('63.2')
    const img = compose(digits.width + 60, digits.height + 40, digits, 30, 20)
    // Dark corner remnants touching the border, as left by a cropped panel
    fillRect(img, 0, 0, 18, 14)
    fillRect(img, img.width - 18, img.height - 14, img.width, img.height)
    expect(decodeSevenSegment(img)).toBe('63.2')
  })

  it('decodes italic (slanted) digits', () => {
    // Many scales use italic 7-segment fonts where adjacent digits
    // overlap in column space; a shear correction must separate them.
    const upright = render('63.2')
    const slope = 0.25 // leaning right: top shifted right vs bottom
    const extra = Math.ceil(slope * upright.height)
    const img: BinaryImage = {
      width: upright.width + extra,
      height: upright.height,
      data: new Uint8Array((upright.width + extra) * upright.height),
    }
    for (let y = 0; y < upright.height; y++) {
      const shift = Math.round(slope * (upright.height - y))
      for (let x = 0; x < upright.width; x++) {
        if (upright.data[y * upright.width + x])
          img.data[y * img.width + (x + shift)] = 1
      }
    }
    expect(decodeSevenSegment(img)).toBe('63.2')
  })

  it('splits digits that touch at the baseline (binarization blur)', () => {
    const img = render('32')
    // A thin ink bridge connecting the bottoms of the two digits
    const xGap = PAD + W
    fillRect(img, xGap, PAD + H - 4, xGap + GAP, PAD + H)
    expect(decodeSevenSegment(img)).toBe('32')
  })

  it('ignores labels above and icons below the digit row', () => {
    const digits = render('63.2')
    const img = compose(digits.width, digits.height + 70, digits, 0, 30)
    // "kg" label above the digits and a small icon below them
    fillRect(img, 40, 8, 64, 20)
    fillRect(img, 50, digits.height + 40, 66, digits.height + 52)
    expect(decodeSevenSegment(img)).toBe('63.2')
  })
})
