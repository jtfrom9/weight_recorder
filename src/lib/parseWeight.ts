const MIN_KG = 0.5
const MAX_KG = 300

/**
 * Extract a plausible weight (kg) from OCR text of a scale display.
 * Returns null when no plausible value can be derived.
 */
export function parseWeight(text: string): number | null {
  const normalized = text.replace(/,/g, '.')
  const match = normalized.match(/\d+(\.\d+)?/)
  if (!match) return null

  let value = Number(match[0])
  // Scales show one decimal digit; a 3+ digit integer almost certainly
  // means OCR dropped the decimal point.
  if (!match[1] && match[0].length >= 3) {
    value = value / 10
  }

  if (value < MIN_KG || value > MAX_KG) return null
  return value
}
