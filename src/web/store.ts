// Lokaler Speicher: Oberfläche liest nur von hier, deshalb ist sie sofort da.
// Jede Änderung wirkt sofort auf dem Gerät und wandert dann zum Server.
import { useSyncExternalStore } from 'react'
import { createCatalog, type Catalog } from '../bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../bring/catalog-fallback.ts'
import type { Need, SentRow } from '../core/demand.ts'
import type { Written } from '../core/reconcile.ts'
import { bundle, type Area, type HistoryRow } from '../core/bundles.ts'
import { applyChanges, inverse, type List, type ListPart } from '../core/lists.ts'
import { DEVICE_SETTINGS, HOUSEHOLD_SETTINGS, withDefaults, type DeviceSettings, type HouseholdSettings } from '../core/settings.ts'
import type { Change, Member, RecordRow } from '../core/sync.ts'
import type { BringItem, PantryItem, PlanEntry, Recipe } from '../core/types.ts'

export type Settings = HouseholdSettings & DeviceSettings
export interface SendJob { sendId: string; listUuid: string; needs: Need[]; removed: string[]; ledger: number; showDishes: boolean }
// Von Hand auf den Listen geändert: abhaken, Menge, verschieben, leeren. undoes: nimmt diesen Eintrag im Verlauf zurück
export interface ListJob { label: string; items: string[]; parts: ListPart[]; undoes?: number }

// Alles, was außerhalb des Geräts passiert. Entwurf: demo.ts, echt: live.ts (Aufgabe 2.4)
// Zahlen, die zurückkommen, sind die Nummer im Verlauf
export interface Backend {
  me: { id: string; name: string }
  lists(): Promise<List[]>
  readList(id: string): Promise<BringItem[]>
  change(job: ListJob): Promise<number>
  send(job: SendJob): Promise<number>
  undoSend(listUuid: string, sendId: string): Promise<void>
  readRecipe(url: string): Promise<Recipe> // für 2.8: Titel und Zutaten im Hintergrund nachladen
  examples?: Record<string, string> // nur im Entwurf: Texte zum Ausprobieren
  push(change: Change): void
}

const readDevice = (): Partial<DeviceSettings> => { try { return JSON.parse(localStorage.getItem('geraet') ?? '{}') as Partial<DeviceSettings> } catch { return {} } }

// Womit sich ein Eintrag zurücknehmen lässt: alte Daten, eine Übergabe oder Änderungen auf den Listen
type Entry = HistoryRow & { before?: { type: string; id: string; data: Record<string, unknown> | null }[]; send?: { list: string; id: string }; back?: ListPart[] }
export interface Mark { items?: string[]; send?: { list: string; id: string } }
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
  get sentRows(): [string, SentRow[]][] { return this.view('sentRows', () => [...this.records.values()].filter((r) => r.type === 'sent' && r.data).map((r) => [r.id, this.sent(r.id).rows])) }
  sent(list: string): { rows: SentRow[]; written: Written[]; version: number } {
    const r = this.records.get(`sent/${list}`)
    return { rows: [], written: [], ...(r?.data as object), version: r?.version ?? 0 }
  }

  // Der eine Weg für alle Änderungen. mark sagt, welche Bilder im Verlauf stehen
  do(label: string, records: Change['records'], mark: Mark = {}): number {
    const before = records.map(({ type, id }) => ({ type, id, data: this.records.get(`${type}/${id}`)?.data ?? null }))
    const seq = this.next
    for (const { type, id, patch } of records) {
      const key = `${type}/${id}`
      const data = patch === null ? null : Object.fromEntries(Object.entries({ ...this.records.get(key)?.data, ...patch }).filter(([, v]) => v !== null && v !== undefined))
      this.records.set(key, { type, id, version: seq, data, deleted: data === null })
    }
    const type = records[0]?.type, area: Area = type === 'plan' || type === 'recipe' || type === 'pantry' ? type : type === 'sent' ? 'bring' : 'other'
    const items = mark.items ?? records.flatMap(({ type, id }, i) => { const d = this.records.get(`${type}/${id}`)?.data ?? before[i]!.data; const n = d?.title ?? d?.name; return n && (area !== 'plan' || type === 'plan') ? [String(n)] : [] })
    this.log({ label, area, items, before, canUndo: area !== 'bring' || Boolean(mark.send), ...(mark.send && { send: mark.send }) })
    this.backend.push({ opId: crypto.randomUUID(), label, items, records })
    this.changed()
    return seq
  }
  private get next() { return (this.history[0]?.seq ?? 0) + 1 }
  log(entry: Pick<Entry, 'label' | 'area' | 'items' | 'canUndo'> & Partial<Entry>): number {
    const seq = this.next
    this.history.unshift({ seq, at: Date.now(), by: this.backend.me.id, undone: false, ...entry })
    return seq
  }

  // Mehrere Einträge auf einmal: neueste zuerst. Klappt es bei Bring! nicht, bleibt der Eintrag stehen
  async undo(...seqs: number[]): Promise<void> {
    for (const seq of [...seqs].sort((a, b) => b - a)) {
      const row = this.history.find((h) => h.seq === seq)
      if (!row?.canUndo || row.undone) continue
      row.undone = true
      try {
        if (row.send) { this.changed(); await this.backend.undoSend(row.send.list, row.send.id); await this.loadList(row.send.list) }
        else if (row.back) await this.change({ label: `Rückgängig: ${row.label}`, items: row.items, parts: row.back, undoes: seq })
        else this.restore(row)
      } catch (error) { row.undone = false; this.changed(); throw error }
    }
  }
  private restore({ seq, label, before = [] }: Entry) {
    const records = before.map(({ type, id, data }) => ({ type, id, patch: data ? { ...Object.fromEntries(Object.keys(this.records.get(`${type}/${id}`)?.data ?? {}).map((k) => [k, null])), ...data } : null }))
    for (const { type, id, patch } of records) this.records.set(`${type}/${id}`, { type, id, version: seq, data: patch && Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== null)), deleted: !patch })
    this.backend.push({ opId: `undo-${seq}`, label: `Rückgängig: ${label}`, records })
    this.changed()
  }

  // ── Listen aus Bring! ─────────────────────────────────────────────────────
  lists: List[] = []
  items = new Map<string, BringItem[]>()
  trouble = '' // warum Bring! gerade nicht antwortet
  private writes = 0; private open = 0; private stale = new Set<string>()
  get main() { const { main } = this.settings; return this.lists.some((l) => l.listUuid === main) ? main : this.lists[0]?.listUuid ?? main }
  async loadLists(): Promise<void> {
    try { this.lists = await this.backend.lists(); this.trouble = '' } catch (error) { this.trouble = error instanceof TypeError ? 'Bring! ist gerade nicht erreichbar.' : (error as Error).message }
    this.changed()
    await Promise.all(this.lists.map((l) => this.loadList(l.listUuid)))
  }
  async loadList(id: string): Promise<void> {
    const at = this.writes
    try {
      const items = await this.backend.readList(id)
      if (this.open) return void this.stale.add(id) // man ändert gerade selbst, der Stand wäre veraltet
      if (at !== this.writes) return this.loadList(id)
      this.items.set(id, items); this.trouble = ''
    } catch (error) { this.trouble = error instanceof TypeError ? 'Bring! ist gerade nicht erreichbar.' : (error as Error).message }
    this.changed()
  }
  // Wirkt sofort. Nimmt Bring! es nicht an, steht alles wieder da wie vorher
  async change(job: ListJob): Promise<number> {
    const put = (parts: ListPart[]) => { for (const { listUuid, changes } of parts) this.items.set(listUuid, applyChanges(this.items.get(listUuid) ?? [], changes)); this.writes++; this.changed() }
    const back = job.parts.map(({ listUuid, changes }) => ({ listUuid, changes: inverse(this.items.get(listUuid) ?? [], changes) }))
    put(job.parts); this.open++
    try { const seq = await this.backend.change(job); this.changed(); return seq } catch (error) { put(back); throw error } finally { if (!--this.open) { const again = [...this.stale]; this.stale.clear(); again.forEach((id) => void this.loadList(id)) } }
  }

  get bundles() { return this.view('bundles', () => bundle(this.history)) }
  member(id?: string) { return this.members.find((m) => m.id === id) }
}

export const store = new Store()
export const useStore = () => { useSyncExternalStore(store.subscribe, store.snapshot); return store }
export const newId = () => crypto.randomUUID().slice(0, 12)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
