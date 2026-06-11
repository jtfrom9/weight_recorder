import { useEffect, useRef, useState } from 'react'
import { parseWeight } from '../lib/parseWeight'
import { recognizeDigits } from '../lib/ocr'

// Region of the video used for OCR, as fractions of the frame
const GUIDE = { x: 0.15, y: 0.35, w: 0.7, h: 0.3 }

interface Props {
  onDetected: (weightKg: number | null) => void
}

export default function CameraCapture({ onDetected }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => stopCamera()
  }, [])

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setActive(false)
  }

  async function startCamera() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 } },
        audio: false,
      })
      streamRef.current = stream
      setActive(true)
      // The video element renders after setActive; attach on next tick
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
    } catch {
      setError(
        'カメラを起動できませんでした。ブラウザのカメラ許可を確認してください。',
      )
    }
  }

  async function capture() {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) return
    setBusy(true)
    setError(null)
    try {
      const canvas = document.createElement('canvas')
      const sx = video.videoWidth * GUIDE.x
      const sy = video.videoHeight * GUIDE.y
      const sw = video.videoWidth * GUIDE.w
      const sh = video.videoHeight * GUIDE.h
      canvas.width = sw
      canvas.height = sh
      canvas.getContext('2d')!.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh)
      const text = await recognizeDigits(canvas)
      const weight = parseWeight(text)
      if (weight === null) {
        setError('数字を読み取れませんでした。明るさや角度を調整して再撮影するか、手入力してください。')
      }
      onDetected(weight)
    } catch {
      setError('読み取り処理に失敗しました。もう一度お試しください。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="camera">
      {!active ? (
        <button className="primary" onClick={startCamera}>
          📷 カメラを起動
        </button>
      ) : (
        <>
          <div className="camera-frame">
            <video ref={videoRef} playsInline muted />
            <div
              className="camera-guide"
              style={{
                left: `${GUIDE.x * 100}%`,
                top: `${GUIDE.y * 100}%`,
                width: `${GUIDE.w * 100}%`,
                height: `${GUIDE.h * 100}%`,
              }}
            />
          </div>
          <p className="hint">枠内に体重計の数字を合わせてください</p>
          <div className="row">
            <button className="primary" onClick={capture} disabled={busy}>
              {busy ? '読み取り中…' : '撮影して読み取る'}
            </button>
            <button onClick={stopCamera}>カメラ停止</button>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
