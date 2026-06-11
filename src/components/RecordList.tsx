import type { WeightRecord } from '../lib/store'

interface Props {
  records: WeightRecord[]
  onDelete: (id: string) => void
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function RecordList({ records, onDelete }: Props) {
  if (records.length === 0) {
    return <p className="empty">まだ記録がありません。</p>
  }

  // Newest first for the history view
  const sorted = [...records].reverse()

  return (
    <ul className="record-list">
      {sorted.map((r) => (
        <li key={r.id}>
          <span className="record-weight">{r.weightKg.toFixed(1)} kg</span>
          <span className="record-time">{formatDateTime(r.timestamp)}</span>
          <button
            className="danger"
            onClick={() => {
              if (confirm(`${r.weightKg.toFixed(1)} kg の記録を削除しますか？`)) {
                onDelete(r.id)
              }
            }}
          >
            削除
          </button>
        </li>
      ))}
    </ul>
  )
}
