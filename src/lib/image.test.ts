import { describe, it, expect } from 'vitest'
import { binarize, clearBorder, findPanelCandidates, type BinaryImage } from './image'

/** Build RGBA pixel data filled with a background level and a brighter/darker box. */
function rgba(width: number, height: number, bg: number, fg: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const x = i % width
    const y = Math.floor(i / width)
    const inBox = x >= 10 && x < 20 && y >= 10 && y < 20
    const v = inBox ? fg : bg
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v
    data[i * 4 + 3] = 255
  }
  return { width, height, data }
}

describe('binarize', () => {
  it('marks dark digits on a light background as foreground', () => {
    const img = binarize(rgba(60, 40, 220, 20))
    expect(img.data[15 * 60 + 15]).toBe(1) // inside the box
    expect(img.data[5 * 60 + 5]).toBe(0) // background
  })

  it('normalizes polarity: light digits on a dark background also become foreground', () => {
    const img = binarize(rgba(60, 40, 20, 220))
    expect(img.data[15 * 60 + 15]).toBe(1)
    expect(img.data[5 * 60 + 5]).toBe(0)
  })
})

describe('binarize with shrink factor', () => {
  it('drops mid-gray blur pixels that a strict threshold excludes', () => {
    // bg=220, digit=30, blur bridge=115 (between digits, above strict cut)
    const width = 60
    const height = 40
    const data = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < width * height; i++) {
      const x = i % width
      const y = Math.floor(i / width)
      let v = 220
      if (y >= 10 && y < 30 && x >= 10 && x < 20) v = 30 // digit stroke
      if (y >= 26 && y < 30 && x >= 20 && x < 30) v = 115 // blur bridge
      if (y >= 10 && y < 30 && x >= 30 && x < 40) v = 30 // digit stroke
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v
      data[i * 4 + 3] = 255
    }
    const loose = binarize({ width, height, data })
    expect(loose.data[27 * width + 25]).toBe(1) // bridge is foreground
    const strict = binarize({ width, height, data }, 0.7)
    expect(strict.data[27 * width + 25]).toBe(0) // bridge removed
    expect(strict.data[15 * width + 15]).toBe(1) // digit survives
  })
})

function blank(width: number, height: number): BinaryImage {
  return { width, height, data: new Uint8Array(width * height) }
}

function fillRect(img: BinaryImage, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) img.data[y * img.width + x] = 1
}

describe('clearBorder', () => {
  it('removes foreground components touching the border, keeps interior ones', () => {
    const img = blank(40, 30)
    fillRect(img, 0, 0, 8, 6) // touches top-left border
    fillRect(img, 15, 10, 25, 20) // interior
    const out = clearBorder(img)
    expect(out.data[2 * 40 + 2]).toBe(0)
    expect(out.data[15 * 40 + 20]).toBe(1)
  })
})

describe('findPanelCandidates', () => {
  it('returns bright component boxes sorted by area, largest first', () => {
    const img = blank(100, 60)
    fillRect(img, 5, 5, 45, 55) // big blob (a foot)
    fillRect(img, 60, 20, 90, 40) // smaller panel-like blob
    const boxes = findPanelCandidates(img)
    expect(boxes).toHaveLength(2)
    expect(boxes[0]).toMatchObject({ x0: 5, y0: 5, x1: 45, y1: 55 })
    expect(boxes[1]).toMatchObject({ x0: 60, y0: 20, x1: 90, y1: 40 })
  })

  it('ignores tiny specks', () => {
    const img = blank(100, 60)
    fillRect(img, 10, 10, 12, 12)
    expect(findPanelCandidates(img)).toHaveLength(0)
  })

  it('ignores a component covering nearly the whole image', () => {
    const img = blank(100, 60)
    fillRect(img, 0, 0, 100, 60)
    expect(findPanelCandidates(img)).toHaveLength(0)
  })
})
