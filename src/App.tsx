import { useMemo, useState } from 'react'
import CameraCapture from './components/CameraCapture'
import WeightChart from './components/WeightChart'
import RecordList from './components/RecordList'
import { RecordStore, type WeightRecord } from './lib/store'

type Tab = 'record' | 'chart' | 'history'

function nowLocalInputValue(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function App() {
  const store = useMemo(() => new RecordStore(localStorage), [])
  const [records, setRecords] = useState<WeightRecord[]>(() => store.list())
  const [tab, setTab] = useState<Tab>('record')
  const [weightInput, setWeightInput] = useState('')
  const [timeInput, setTimeInput] = useState(nowLocalInputValue)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  function handleDetected(weightKg: number | null) {
    if (weightKg !== null) {
      setWeightInput(weightKg.toFixed(1))
      setTimeInput(nowLocalInputValue())
      setSavedMessage(null)
    }
  }

  function handleSave() {
    const weight = Number(weightInput)
    if (!Number.isFinite(weight) || weight <= 0) return
    const iso = new Date(timeInput).toISOString()
    store.add(weight, iso)
    setRecords(store.list())
    setWeightInput('')
    setTimeInput(nowLocalInputValue())
    setSavedMessage(`${weight.toFixed(1)} kg を記録しました`)
  }

  function handleDelete(id: string) {
    store.remove(id)
    setRecords(store.list())
  }

  return (
    <div className="app">
      <header>
        <h1>⚖️ 体重レコーダー</h1>
      </header>

      <nav className="tabs">
        <button className={tab === 'record' ? 'active' : ''} onClick={() => setTab('record')}>
          記録
        </button>
        <button className={tab === 'chart' ? 'active' : ''} onClick={() => setTab('chart')}>
          グラフ
        </button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
          履歴
        </button>
      </nav>

      <main>
        {tab === 'record' && (
          <section>
            <CameraCapture onDetected={handleDetected} />
            <div className="form">
              <label>
                体重 (kg)
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0"
                  placeholder="例: 65.4"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                />
              </label>
              <label>
                日時
                <input
                  type="datetime-local"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                />
              </label>
              <button
                className="primary"
                onClick={handleSave}
                disabled={!weightInput || !timeInput}
              >
                保存
              </button>
              {savedMessage && <p className="saved">{savedMessage}</p>}
            </div>
          </section>
        )}
        {tab === 'chart' && <WeightChart records={records} />}
        {tab === 'history' && <RecordList records={records} onDelete={handleDelete} />}
      </main>

      <footer>
        <p>データはこの端末のブラウザにのみ保存されます</p>
      </footer>
    </div>
  )
}
