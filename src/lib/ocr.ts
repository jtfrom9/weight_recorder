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

/** Run Tesseract on an already-preprocessed (binarized) canvas. */
export async function recognizeDigits(
  canvas: HTMLCanvasElement,
): Promise<string> {
  const worker = await getWorker()
  const result = await worker.recognize(canvas)
  return result.data.text
}
