import { describe, it, expect } from 'vitest'
import { parseWeight } from './parseWeight'

describe('parseWeight', () => {
  it('parses a plain decimal reading', () => {
    expect(parseWeight('65.4')).toBe(65.4)
  })

  it('ignores surrounding unit text and whitespace', () => {
    expect(parseWeight(' 65.4 kg\n')).toBe(65.4)
  })

  it('accepts comma as decimal separator', () => {
    expect(parseWeight('65,4')).toBe(65.4)
  })

  it('inserts a decimal point when OCR misses it (3+ digits)', () => {
    // Scales show one decimal; "654" is almost certainly 65.4
    expect(parseWeight('654')).toBe(65.4)
    expect(parseWeight('1234')).toBe(123.4)
  })

  it('keeps 1-2 digit integers as-is', () => {
    expect(parseWeight('65')).toBe(65)
    expect(parseWeight('8')).toBe(8)
  })

  it('returns null for text without digits', () => {
    expect(parseWeight('abc')).toBeNull()
    expect(parseWeight('')).toBeNull()
  })

  it('returns null for implausible weights', () => {
    expect(parseWeight('9999')).toBeNull() // 999.9 kg is out of range
    expect(parseWeight('0')).toBeNull()
  })

  it('parses small decimal readings (e.g. pets, babies)', () => {
    expect(parseWeight('3.2')).toBe(3.2)
  })
})
