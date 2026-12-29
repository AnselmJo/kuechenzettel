// Lokaler Speicher: Oberfläche liest nur von hier, deshalb ist sie sofort da.
// Jede Änderung wirkt sofort auf dem Gerät und wandert dann zum Server.
import { useSyncExternalStore } from 'react'
import { createCatalog, type Catalog } from '../bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../bring/catalog-fallback.ts'
import type { Need, SentRow } from '../core/demand.ts'
import type { Written } from '../core/reconcile.ts'
import { bundle, type Area, type HistoryRow } from '../core/bundles.ts'
import { DEVICE_SETTINGS, HOUSEHOLD_SETTINGS, withDefaults, type DeviceSettings, type HouseholdSettings } from '../core/settings.ts'
import type { Change, Member, RecordRow } from '../core/sync.ts'
import type { BringItem, PantryItem, PlanEntry, Recipe } from '../core/types.ts'

export type Settings = HouseholdSettings & DeviceSettings
export interface SendJob { sendId: string; listUuid: string; needs: Need[]; removed: string[]; ledger: number; showDishes: boolean }
export interface SendResult { added: number; updated: number; removed: number }

// Alles, was außerhalb des Geräts passiert. Entwurf: demo.ts, echt: live.ts (Aufgabe 1.2)
export interface Backend {
  me: { id: string; name: string }
  lists(): Promise<{ listUuid: string; name: string }[]>
  readList(id: string): Promise<BringItem[]>
  clearList(id: string): Promise<() => Promise<void>>
  tick(id: string, item: BringItem): Promise<() => Promise<void>> // abhaken, gibt Rückweg zurück
  send(job: SendJob): Promise<SendResult>
  undoSend(listUuid: string, sendId: string): Promise<void>
  readRecipe(url: string): Promise<Recipe>
  push(change: Change): void
}

const readDevice = (): Partial<DeviceSettings> => { try { return JSON.parse(localStorage.getItem('geraet') ?? '{}') as Partial<DeviceSettings> } catch { return {} } }

type Entry = HistoryRow & { before?: { type: string; id: string; data: Record<string, unknown> | null }[]; send?: { list: string; id: string } }
export interface Mark { items?: string[]; area?: Area; send?: { list: string; id: string } }
type Listener = () => void
export class Store {
  records = new Map<string, RecordRow>()
  history: Entry[] = []
  members: Member[] = []
  name = ''
  version = 0
  catalog: Catalog = createCatalog(FALLBACK_ARTICLES)
  backend!: Backend
  private listeners = new Set<Listener>()
  private views = new Map<string, unknown>()

  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l) } }
  snapshot = () => this.version
  changed() { this.version++; this.views.clear(); this.listeners.forEach((l) => l()) }

  private view<T>(key: string, make: () => T): T {
    if (!this.views.has(key)) this.views.set(key, make())
    return this.views.get(key) as T
  }
  list<T>(type: string): T[] { return this.view(type, () => [...this.records.values()].filter((r) => r.type === type && r.data).map((r) => ({ ...r.data, id: r.id }) as T)) }
  get plan() { return this.list<PlanEntry>('plan') }
  get recipes() { return this.list<Recipe & { id: string }>('recipe') }
  get recipeMap() { return this.view('recipeMap', () => new Map(this.recipes.map((r) => [r.id, r]))) }
  get pantry() { return this.list<PantryItem>('pantry') }
  // Haushalt: für alle gleich. Gerät: bleibt auf diesem Handy
  get settings(): Settings { return this.view('settings', () => ({ ...withDefaults(HOUSEHOLD_SETTINGS, this.records.get('setting/app')?.data ?? {}), ...withDefaults(DEVICE_SETTINGS, this.device) })) }
  private device: Partial<DeviceSettings> = readDevice()
  setDevice(patch: Partial<DeviceSettings>) { this.device = { ...this.device, ...patch }; try { localStorage.setItem('geraet', JSON.stringify(this.device)) } catch { /* gilt dann nur bis zum Schließen */ } this.changed() }
  sent(list: string): { rows: SentRow[]; written: Written[]; version: number } {
    const r = this.records.get(`sent/${list}`)
    return { rows: [], written: [], ...(r?.data as object), version: r?.version ?? 0 }
  }

  // Der eine Weg für alle Änderungen. mark sagt, welche Bilder im Verlauf stehen
  do(label: string, records: Change['records'], mark: Mark = {}): number {
    const before = records.map(({ type, id }) => ({ type, id, data: this.records.get(`${type}/${id}`)?.data ?? null }))
    const seq = (this.history[0]?.seq ?? 0) + 1
    for (const { type, id, patch } of records) {
      const key = `${type}/${id}`
      const data = patch === null ? null : Object.fromEntries(Object.entries({ ...this.records.get(key)?.data, ...patch }).filter(([, v]) => v !== null && v !== undefined))
      this.records.set(key, { type, id, version: seq, data, deleted: data === null })
    }
    const type = records[0]?.type, area: Area = mark.area ?? (type === 'plan' || type === 'recipe' || type === 'pantry' ? type : type === 'sent' ? 'bring' : 'other')
    const items = mark.items ?? records.flatMap(({ type, id }, i) => { const d = this.records.get(`${type}/${id}`)?.data ?? before[i]!.data; const n = d?.title ?? d?.name; return n && (area !== 'plan' || type === 'plan') ? [String(n)] : [] })
    this.history.unshift({ seq, at: Date.now(), by: this.backend.me.id, label, area, items, undone: false, canUndo: area !== 'bring' || Boolean(mark.send), before, ...(mark.send && { send: mark.send }) })
    this.seen = seq
    this.backend.push({ opId: crypto.randomUUID(), label, items, records })
    this.changed()
    return seq
  }

  undo(seq: number) {
    const row = this.history.find((h) => h.seq === seq)
    if (!row || row.undone) return
    row.undone = true; row.canUndo = false
    if (row.send) return void this.backend.undoSend(row.send.list, row.send.id)
    const records = (row.before ?? []).map(({ type, id, data }) => ({ type, id, patch: data ? { ...Object.fromEntries(Object.keys(this.records.get(`${type}/${id}`)?.data ?? {}).map((k) => [k, null])), ...data } : null }))
    for (const { type, id, patch } of records) this.records.set(`${type}/${id}`, { type, id, version: seq, data: patch && Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== null)), deleted: !patch })
    this.backend.push({ opId: `undo-${seq}`, label: `Rückgängig: ${row.label}`, records })
    this.changed()
  }
  get bundles() { return this.view('bundles', () => bundle(this.history)) }
  seen = 0 // bis hierhin hat man den Verlauf gesehen
  get news() { return this.bundles.filter((b) => b.key > this.seen && b.by !== this.backend.me.id).length }
  member(id?: string) { return this.members.find((m) => m.id === id) }
}

export const store = new Store()
export const useStore = () => { useSyncExternalStore(store.subscribe, store.snapshot); return store }
export const newId = () => crypto.randomUUID().slice(0, 12)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
