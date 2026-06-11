import { describe, it, expect } from 'vitest'
import { binarize } from './image'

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
