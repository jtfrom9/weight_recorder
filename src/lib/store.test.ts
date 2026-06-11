import { describe, it, expect, beforeEach } from 'vitest'
import { RecordStore, STORAGE_KEY } from './store'

function fakeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, v),
  }
}

describe('RecordStore', () => {
  let storage: Storage
  let store: RecordStore

  beforeEach(() => {
    storage = fakeStorage()
    store = new RecordStore(storage)
  })

  it('starts empty', () => {
    expect(store.list()).toEqual([])
  })

  it('adds a record and returns it with an id', () => {
    const rec = store.add(65.4, '2026-06-11T08:00:00.000Z')
    expect(rec.weightKg).toBe(65.4)
    expect(rec.timestamp).toBe('2026-06-11T08:00:00.000Z')
    expect(rec.id).toBeTruthy()
    expect(store.list()).toEqual([rec])
  })

  it('lists records sorted by timestamp ascending', () => {
    const b = store.add(66, '2026-06-12T08:00:00.000Z')
    const a = store.add(65, '2026-06-10T08:00:00.000Z')
    expect(store.list().map((r) => r.id)).toEqual([a.id, b.id])
  })

  it('deletes a record by id', () => {
    const rec = store.add(65.4, '2026-06-11T08:00:00.000Z')
    store.remove(rec.id)
    expect(store.list()).toEqual([])
  })

  it('persists records to the given storage', () => {
    store.add(65.4, '2026-06-11T08:00:00.000Z')
    const reloaded = new RecordStore(storage)
    expect(reloaded.list()).toHaveLength(1)
    expect(reloaded.list()[0].weightKg).toBe(65.4)
  })

  it('recovers from corrupt storage content', () => {
    storage.setItem(STORAGE_KEY, '{not json')
    const reloaded = new RecordStore(storage)
    expect(reloaded.list()).toEqual([])
  })
})
