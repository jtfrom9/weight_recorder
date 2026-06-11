export const STORAGE_KEY = 'weight-records'

export interface WeightRecord {
  id: string
  weightKg: number
  /** ISO 8601 timestamp */
  timestamp: string
}

export class RecordStore {
  private records: WeightRecord[]

  constructor(private storage: Storage) {
    this.records = this.load()
  }

  list(): WeightRecord[] {
    return [...this.records].sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp),
    )
  }

  add(weightKg: number, timestamp: string): WeightRecord {
    const record: WeightRecord = {
      id: crypto.randomUUID(),
      weightKg,
      timestamp,
    }
    this.records.push(record)
    this.save()
    return record
  }

  remove(id: string): void {
    this.records = this.records.filter((r) => r.id !== id)
    this.save()
  }

  private load(): WeightRecord[] {
    try {
      const raw = this.storage.getItem(STORAGE_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
    } catch {
      return []
    }
  }

  private save(): void {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.records))
  }
}
