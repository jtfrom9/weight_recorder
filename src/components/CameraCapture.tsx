import { useEffect, useRef, useState } from 'react'
import { readScale } from '../lib/readScale'

// Region of the video used for OCR, as fractions of the frame
const GUIDE = { x: 0.15, y: 0.35, w: 0.7, h: 0.3 }
// Downscale the crop for the live decoder to keep scanning cheap
const SCAN_WIDTH = 480
const SCAN_INTERVAL_MS = 700

interface Props {
  onDetected: (weightKg: number | null) => void
}

export default function CameraCapture({ onDetected }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanningRef = useRef(false)
  const streakRef = useRef<{ value: number; count: number } | null>(null)
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [liveValue, setLiveValue] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [debugUrl, setDebugUrl] = useState<string | null>(null)

  useEffect(() => {
    return () => stopCamera()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Continuously scan frames with the fast 7-segment decoder
  useEffect(() => {
    if (!active) return
    const id = setInterval(async () => {
      if (scanningRef.current) return
      const canvas = grabRegion()
      if (!canvas) return
      scanningRef.current = true
      try {
        const reading = await readScale(canvas, { useTesseract: false })
        const value = reading.weightKg
        if (value !== null) {
          const streak = streakRef.current
          streakRef.current =
            streak && streak.value === value
              ? { value, count: streak.count + 1 }
              : { value, count: 1 }
          // Only trust a value seen in two consecutive frames
          if (streakRef.current.count >= 2) setLiveValue(value)
        } else {
          streakRef.current = null
        }
      } catch {
        // live scan is best-effort; ignore individual frame failures
      } finally {
        scanningRef.current = false
      }
    }, SCAN_INTERVAL_MS)
    return () => clearInterval(id)
  }, [active])

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setActive(false)
    setLiveValue(null)
  }

  async function startCamera() {
    setError(null)
    setDebugUrl(null)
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

  function grabRegion(): HTMLCanvasElement | null {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) return null
    const sx = video.videoWidth * GUIDE.x
    const sy = video.videoHeight * GUIDE.y
    const sw = video.videoWidth * GUIDE.w
    const sh = video.videoHeight * GUIDE.h
    const scale = Math.min(1, SCAN_WIDTH / sw)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(sw * scale)
    canvas.height = Math.round(sh * scale)
    canvas
      .getContext('2d')!
      .drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  async function capture() {
    const canvas = grabRegion()
    if (!canvas) return
    setBusy(true)
    setError(null)
    setDebugUrl(null)
    try {
      const reading = await readScale(canvas, { useTesseract: true })
      if (reading.weightKg === null) {
        setError(
          '数字を読み取れませんでした。下の画像が読み取り対象です。数字の部分が白黒くっきり写るよう、明るさ・距離・角度を調整してください。',
        )
        setDebugUrl(reading.debugCanvas.toDataURL())
      }
      onDetected(reading.weightKg)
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
          {liveValue !== null && (
            <div className="live-reading">
              <span>
                読み取り値: <strong>{liveValue.toFixed(1)} kg</strong>
              </span>
              <button
                className="primary"
                onClick={() => onDetected(liveValue)}
              >
                この値を使う
              </button>
            </div>
          )}
          <div className="row">
            <button className="primary" onClick={capture} disabled={busy}>
              {busy ? '読み取り中…' : '撮影して読み取る'}
            </button>
            <button onClick={stopCamera}>カメラ停止</button>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {debugUrl && <img className="debug-image" src={debugUrl} alt="読み取り対象の画像" />}
    </div>
  )
}
