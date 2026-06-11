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

describe('decodeSevenSegment', () => {
  it.each([...'0123456789'])('decodes single digit %s', (d) => {
    expect(decodeSevenSegment(render(d))).toBe(d)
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
})
