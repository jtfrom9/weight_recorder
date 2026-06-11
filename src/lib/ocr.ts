import { createWorker, PSM, type Worker } from 'tesseract.js'

let workerPromise: Promise<Worker> | null = null

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const worker = await createWorker('eng')
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789.',
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
      })
      return worker
    })()
  }
  return workerPromise
}

/**
 * Binarize a captured frame so Tesseract sees dark digits on a white
 * background regardless of the scale's LCD polarity.
 */
export function preprocess(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext('2d')!
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { data } = image

  const histogram = new Array<number>(256).fill(0)
  const gray = new Uint8Array(data.length / 4)
  for (let i = 0; i < gray.length; i++) {
    const v = Math.round(
      0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2],
    )
    gray[i] = v
    histogram[v]++
  }

  // Otsu's method for the binarization threshold
  const total = gray.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * histogram[i]
  let sumBg = 0
  let weightBg = 0
  let maxVariance = 0
  let threshold = 128
  for (let t = 0; t < 256; t++) {
    weightBg += histogram[t]
    if (weightBg === 0) continue
    const weightFg = total - weightBg
    if (weightFg === 0) break
    sumBg += t * histogram[t]
    const meanBg = sumBg / weightBg
    const meanFg = (sum - sumBg) / weightFg
    const variance = weightBg * weightFg * (meanBg - meanFg) ** 2
    if (variance > maxVariance) {
      maxVariance = variance
      threshold = t
    }
  }

  let darkCount = 0
  for (let i = 0; i < gray.length; i++) {
    if (gray[i] <= threshold) darkCount++
  }
  // Digits are the minority of pixels; make them the dark side.
  const invert = darkCount > gray.length / 2

  for (let i = 0; i < gray.length; i++) {
    const isDark = gray[i] <= threshold
    const v = (invert ? !isDark : isDark) ? 0 : 255
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v
    data[i * 4 + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

export async function recognizeDigits(
  canvas: HTMLCanvasElement,
): Promise<string> {
  const worker = await getWorker()
  const result = await worker.recognize(preprocess(canvas))
  return result.data.text
}
