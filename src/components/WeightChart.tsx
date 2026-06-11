import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import type { WeightRecord } from '../lib/store'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip)

function formatLabel(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export default function WeightChart({ records }: { records: WeightRecord[] }) {
  if (records.length === 0) {
    return <p className="empty">まだ記録がありません。体重を記録するとグラフが表示されます。</p>
  }

  const data = {
    labels: records.map((r) => formatLabel(r.timestamp)),
    datasets: [
      {
        label: '体重 (kg)',
        data: records.map((r) => r.weightKg),
        borderColor: '#1a7f64',
        backgroundColor: '#1a7f64',
        tension: 0.25,
        pointRadius: 4,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        title: { display: true, text: 'kg' },
      },
    },
  }

  return (
    <div className="chart-wrap">
      <Line data={data} options={options} />
    </div>
  )
}
