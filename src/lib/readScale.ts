import {
  binarize,
  binarizeBright,
  cropRgba,
  findPanelCandidates,
  toCanvas,
  type RgbaImage,
} from './image'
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
 *
 * The frame usually contains far more than the LCD (feet, the scale
 * body, floor), so bright regions are extracted as panel candidates
 * and each is binarized locally and decoded with the 7-segment
 * decoder. Optionally falls back to Tesseract OCR on the whole frame.
 */
export async function readScale(
  canvas: HTMLCanvasElement,
  opts: { useTesseract: boolean },
): Promise<ScaleReading> {
  const ctx = canvas.getContext('2d')!
  const image: RgbaImage = ctx.getImageData(0, 0, canvas.width, canvas.height)

  const candidates = findPanelCandidates(binarizeBright(image))
  const regions = [...candidates.map((box) => cropRgba(image, box)), image]

  // Stricter thresholds erode the blur that fuses adjacent digits
  const SHRINK_FACTORS = [1, 0.8, 0.65]

  let fallbackDebug: HTMLCanvasElement | null = null
  for (const region of regions) {
    for (const shrink of SHRINK_FACTORS) {
      const bin = binarize(region, shrink)
      const text = decodeSevenSegment(bin)
      if (text !== null) {
        const weight = parseWeight(text)
        if (weight !== null) {
          return { weightKg: weight, raw: text, debugCanvas: toCanvas(bin) }
        }
      }
      if (region === image && shrink === 1) fallbackDebug = toCanvas(bin)
    }
  }

  const debugCanvas = fallbackDebug!
  if (opts.useTesseract) {
    const text = await recognizeDigits(debugCanvas)
    return { weightKg: parseWeight(text), raw: text.trim(), debugCanvas }
  }
  return { weightKg: null, raw: '', debugCanvas }
}
