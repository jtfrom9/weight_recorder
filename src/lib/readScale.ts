import { binarize, toCanvas } from './image'
import { decodeSevenSegment } from './sevenSeg'
import { parseWeight } from './parseWeight'
import { recognizeDigits } from './ocr'

export interface ScaleReading {
  weightKg: number | null
  /** Raw decoded text, for diagnostics */
  raw: string
  /** What the recognizer actually saw (binarized crop) */
  debugCanvas: HTMLCanvasElement
}

/**
 * Read a weight from a cropped scale-display frame.
 * Tries the fast 7-segment decoder first; optionally falls back to
 * Tesseract OCR (slow, downloads language data on first use).
 */
export async function readScale(
  canvas: HTMLCanvasElement,
  opts: { useTesseract: boolean },
): Promise<ScaleReading> {
  const ctx = canvas.getContext('2d')!
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const bin = binarize(image)
  const debugCanvas = toCanvas(bin)

  const sevenSeg = decodeSevenSegment(bin)
  if (sevenSeg !== null) {
    const weight = parseWeight(sevenSeg)
    if (weight !== null) return { weightKg: weight, raw: sevenSeg, debugCanvas }
  }

  if (opts.useTesseract) {
    const text = await recognizeDigits(debugCanvas)
    const weight = parseWeight(text)
    return { weightKg: weight, raw: text.trim(), debugCanvas }
  }

  return { weightKg: null, raw: sevenSeg ?? '', debugCanvas }
}
