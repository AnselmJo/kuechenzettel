// Lokaler Speicher: Oberfläche liest nur von hier, deshalb ist sie sofort da.
// Jede Änderung wirkt sofort auf dem Gerät und wandert dann zum Server.
import { useSyncExternalStore } from 'react'
import { createCatalog, type Catalog } from '../bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../bring/catalog-fallback.ts'
import type { Need, SentRow } from '../core/demand.ts'
import type { Written } from '../core/reconcile.ts'
import { bundle, withDirect, type Area, type Direct, type HistoryRow } from '../core/bundles.ts'
import { applyChanges, inverse, type List, type ListPart } from '../core/lists.ts'
import { DEVICE_SETTINGS, HOUSEHOLD_SETTINGS, withDefaults, type DeviceSettings, type HouseholdSettings } from '../core/settings.ts'
import type { Change, Member, RecordRow } from '../core/sync.ts'
import type { BringItem, PantryItem, PlanEntry, Recipe } from '../core/types.ts'

export type Settings = HouseholdSettings & DeviceSettings
export interface SendJob { sendId: string; listUuid: string; needs: Need[]; removed: string[]; ledger: number; showDishes: boolean }
// Von Hand auf den Listen geändert: abhaken, Menge, verschieben, leeren. undoes: nimmt diesen Eintrag im Verlauf zurück
export interface ListJob { label: string; items: string[]; parts: ListPart[]; undoes?: number }

// Noch nicht vom Server bestätigt. undo: nimmt diesen Eintrag im Verlauf zurück
export interface Pending { opId: string; label: string; items?: string[]; records: Change['records']; undo?: Entry }

// Alles, was außerhalb des Geräts passiert. Entwurf: demo.ts, echt: live.ts
// Zahlen, die zurückkommen, sind die Nummer im Verlauf
export interface Backend {
  me: { id: string; name: string }
  lists(): Promise<List[]>
  readList(id: string): Promise<BringItem[]>
  activity(id: string): Promise<{ type: 'added' | 'changed' | 'removed'; by: string; at: number; items: { itemId: string }[] }[]> // was in Bring! geändert wurde, by: Kennung bei Bring!
  change(job: ListJob): Promise<number>
  send(job: SendJob): Promise<{ seq: number; note?: string }> // note: gesendet, aber etwas fehlt noch
  undoSend(listUuid: string, sendId: string): Promise<void>
  readRecipe(url: string): Promise<Recipe>
  putImage(image: Blob): Promise<string> // Adresse des Bildes für das Rezept
  push(change: Pending): void // quittiert mit store.settle oder store.reject
  sync?(): Promise<void> // auf den neuesten Stand warten
  examples?: Record<string, string> // nur im Entwurf: Texte zum Ausprobieren
  account?: Account // nur echt
}
export interface Account {
  bring: boolean // mit Bring! verbunden
  households: { key: string; name: string }[]; home: string
  switchTo(key: string): void
  invite(): Promise<string>; dropInvites(): Promise<void>
  remove(id: string): Promise<void>
  connectBring(email: string, password: string): Promise<void>; forgetBring(): Promise<void>
  official(needs: Need[], title: string): Promise<string> // ohne Bring!-Konto: Link, der die Bring!-App mit einer Auswahl öffnet
  signOut(everywhere: boolean): Promise<void>
  backup(): Promise<Blob>; restore(file: unknown): Promise<void>
  deleteAccount(): Promise<void>; deleteHousehold(): Promise<void>
}

type Rec = RecordRow
export interface Entry extends HistoryRow { opId?: string; was?: number; before?: { type: string; id: string; data: Record<string, unknown> | null }[]; back?: ListPart[] } // was: Nummer, bevor der Server seine vergab
interface Mark { items?: string[]; send?: { list: string; id: string } }
type Listener = () => void

const readDevice = (): Partial<DeviceSettings> => { try { return JSON.parse(localStorage.getItem('geraet') ?? '{}') as Partial<DeviceSettings> } catch { return {} } }

const applyTo = (map: Map<string, Rec>, records: Change['records']) => {
  for (const { type, id, patch } of records) {
    const key = `${type}/${id}`, old = map.get(key), data = patch === null ? null : Object.fromEntries(Object.entries({ ...old?.data, ...patch }).filter(([, v]) => v !== null && v !== undefined))
    map.set(key, { type, id, version: old?.version ?? 0, data, deleted: data === null })
  }
}

export class Store {
  private base = new Map<string, Rec>() // vom Server bestätigt
  pending: Pending[] = []
  records = new Map<string, Rec>() // was man sieht: bestätigt plus eigene Änderungen
  members: Member[] = []
  history: Entry[] = []
  offline = false
  version = 0
  catalog: Catalog = createCatalog(FALLBACK_ARTICLES)
  backend!: Backend
  say: (text: string, tone?: 'bad') => void = () => {} // Meldung ohne eigenen Tipp, zum Beispiel wenn der Server etwas ablehnt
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
  get plan() { return this.view('days', () => this.list<PlanEntry>('plan').map((e) => ({ ...e, date: e.date ?? null }))) }
  get recipes() { return this.view('recipes', () => this.list<Recipe & { id: string }>('recipe').map((r) => ({ ...r, ingredients: r.ingredients ?? [] }))) }
  get recipeMap() { return this.view('recipeMap', () => new Map(this.recipes.map((r) => [r.id, r]))) }
  get pantry() { return this.list<PantryItem>('pantry') }
  // Haushalt: für alle gleich. Gerät: bleibt auf diesem Handy
  get settings(): Settings { return this.view('settings', () => ({ ...withDefaults(HOUSEHOLD_SETTINGS, this.records.get('setting/app')?.data ?? {}), ...withDefaults(DEVICE_SETTINGS, this.device) })) }
  private device: Partial<DeviceSettings> = readDevice()
  setDevice(patch: Partial<DeviceSettings>) { this.device = { ...this.device, ...patch }; try { localStorage.setItem('geraet', JSON.stringify(this.device)) } catch { /* gilt dann nur bis zum Schließen */ } this.changed() }
  get sentRows(): [string, SentRow[]][] { return this.view('sentRows', () => [...this.records.values()].filter((r) => r.type === 'sent' && r.data).map((r) => [r.id, this.sent(r.id).rows])) }
  get sentWritten(): Written[] { return this.sentRows.flatMap(([id]) => this.sent(id).written) }
  sent(list: string): { rows: SentRow[]; written: Written[]; version: number; sendId?: string } {
    const r = this.records.get(`sent/${list}`)
    return { rows: [], written: [], ...(r?.data as object), version: r?.version ?? 0 }
  }

  // ── Der eine Weg für alle Änderungen: erst hier, dann zum Server ──────────
  private local = 0 // eigene Nummern zählen abwärts, bis der Server seine vergibt
  do(label: string, records: Change['records'], mark: Mark = {}): number {
    const before = records.map(({ type, id }) => ({ type, id, data: this.records.get(`${type}/${id}`)?.data ?? null })), opId = crypto.randomUUID(), kind = records[0]?.type
    const area: Area = kind === 'plan' || kind === 'recipe' || kind === 'pantry' ? kind : kind === 'sent' ? 'bring' : 'other'
    const items = mark.items ?? records.flatMap(({ type, id, patch }, i) => { const d = { ...(before[i]!.data ?? this.records.get(`${type}/${id}`)?.data), ...patch }; const n = d.title ?? d.name; return n && (area !== 'plan' || type === 'plan') ? [String(n)] : [] })
    const seq = this.log({ label, area, items, before, opId, canUndo: area !== 'bring' || Boolean(mark.send), ...(mark.send && { send: mark.send }) })
    this.enqueue({ opId, label, items, records })
    return seq
  }
  log(entry: Pick<Entry, 'label' | 'area' | 'items' | 'canUndo'> & Partial<Entry>): number {
    const seq = --this.local
    this.history.unshift({ seq, at: Date.now(), by: this.backend.me.id, undone: false, ...entry })
    return seq
  }
  private enqueue(p: Pending) { this.pending.push(p); applyTo(this.records, p.records); this.backend.push(p); this.changed() }
  rebuild() { this.records = new Map(this.base); for (const p of this.pending) applyTo(this.records, p.records); this.changed() }

  // ── Vom Server ────────────────────────────────────────────────────────────
  receive(rows: Rec[], fresh = false) { for (const r of rows) if (r.type === 'sent' && this.base.get(`sent/${r.id}`)?.version !== r.version) this.bookAt.set(r.id, Date.now()); if (fresh) this.base.clear(); for (const r of rows) this.base.set(`${r.type}/${r.id}`, r); this.rebuild() }
  // Bestätigt. Ohne Nummer (Entwurf) gilt die eigene Änderung selbst als neuer Stand
  settle(opId: string, seq?: number) {
    const p = this.pending.find((x) => x.opId === opId)
    if (!p) return
    this.pending = this.pending.filter((x) => x !== p)
    if (seq === undefined) applyTo(this.base, p.records)
    else if (!p.undo) { const row = this.history.find((h) => h.opId === opId); if (row && row.seq < 0) { row.was = row.seq; row.seq = seq } }
    this.rebuild()
  }
  // Abgelehnt: verwerfen, zurückrollen, melden. Nie endlos wiederholen
  reject(opId: string, message: string) {
    const p = this.pending.find((x) => x.opId === opId)
    if (!p) return
    this.pending = this.pending.filter((x) => x !== p && (p.undo || x.undo?.opId !== opId))
    if (p.undo) p.undo.undone = false; else this.history = this.history.filter((h) => h.opId !== opId)
    this.rebuild(); this.say(`${p.label}: ${message}`, 'bad')
  }
  // Eine Änderung steht im Verlauf, von wem auch immer
  noted(row: HistoryRow, opId: string) {
    if (opId.startsWith('undo-')) { const of = this.history.find((h) => `undo-${h.seq}` === opId || (h.send && `undo-${h.send.id}` === opId)); if (of) { of.undone = true; of.canUndo = false } }
    else {
      if (row.send) for (const h of this.history) if (h.send?.list === row.send.list) h.canUndo = false // nur die letzte Übergabe lässt sich zurücknehmen
      const mine = this.history.find((h) => h.opId === opId || h.seq === row.seq)
      if (mine) Object.assign(mine, row, { opId, ...(mine.seq < 0 && { was: mine.seq }) }); else this.history.unshift({ ...row, opId })
    }
    this.changed()
  }

  // Mehrere Einträge auf einmal: neueste zuerst. Klappt es bei Bring! nicht, bleibt der Eintrag stehen
  async undo(...seqs: number[]): Promise<void> {
    for (const row of this.history.filter((h) => seqs.includes(h.seq) || (h.was !== undefined && seqs.includes(h.was)))) {
      if (!row.canUndo || row.undone) continue
      row.undone = true
      try {
        if (row.send) { this.changed(); const { send } = row; await this.linked(() => this.backend.undoSend(send.list, send.id)); await this.loadList(send.list) }
        else if (row.area === 'list') { this.changed(); await this.change({ label: `Rückgängig: ${row.label}`, items: row.items, parts: row.back ?? [], undoes: row.seq }); if (!row.back) await this.loadLists() }
        else this.restore(row)
      } catch (error) { row.undone = false; this.changed(); throw error }
    }
  }
  private restore(row: Entry) {
    const records = (row.before ?? []).map(({ type, id, data }) => ({ type, id, patch: data ? { ...Object.fromEntries(Object.keys(this.records.get(`${type}/${id}`)?.data ?? {}).map((k) => [k, null])), ...data } : null }))
    this.enqueue({ opId: crypto.randomUUID(), label: `Rückgängig: ${row.label}`, records, undo: row })
  }

  // ── Listen aus Bring! ─────────────────────────────────────────────────────
  lists: List[] = []
  items = new Map<string, BringItem[]>()
  loadedAt = new Map<string, number>() // wann das Laden begann, so alt ist der Stand höchstens
  private bookAt = new Map<string, number>()
  // Kennt der Stand der Liste schon die letzte Übergabe? Sonst sähe frisch Gesendetes aus wie gekauft
  current(id: string) { return this.items.has(id) && (this.loadedAt.get(id) ?? 0) >= (this.bookAt.get(id) ?? 0) }
  trouble = '' // warum Bring! gerade nicht antwortet
  unlinked = false // Bring! will neu verbunden werden
  private writes = 0; private open = 0; private stale = new Set<string>()
  get main() { const { main } = this.settings; return this.lists.some((l) => l.listUuid === main) ? main : this.lists[0]?.listUuid ?? main }
  private failed(error: unknown) { this.unlinked = (error as { kind?: string }).kind === 'expired'; this.trouble = error instanceof TypeError ? 'Bring! ist gerade nicht erreichbar.' : (error as Error).message }
  async loadLists(): Promise<void> {
    try { this.lists = await this.backend.lists(); this.trouble = ''; this.unlinked = false } catch (error) { this.failed(error) }
    this.changed()
    if (!this.trouble) await Promise.all(this.lists.map((l) => this.loadList(l.listUuid)))
  }
  async loadList(id: string): Promise<void> {
    const at = this.writes, began = Date.now()
    try {
      const items = await this.backend.readList(id)
      if (this.open) return void this.stale.add(id) // man ändert gerade selbst, der Stand wäre veraltet
      if (at !== this.writes) return this.loadList(id)
      if ((this.loadedAt.get(id) ?? 0) > began) return // eine spätere Anfrage war schneller, die weiß es besser
      this.items.set(id, items); this.loadedAt.set(id, began); this.trouble = ''
    } catch (error) { this.failed(error) }
    this.changed()
  }
  // Wirkt sofort. Nimmt Bring! es nicht an, steht alles wieder da wie vorher
  async change(job: ListJob): Promise<number> {
    const put = (parts: ListPart[]) => { for (const { listUuid, changes } of parts) this.items.set(listUuid, applyChanges(this.items.get(listUuid) ?? [], changes)); this.writes++; this.changed() }
    const back = job.parts.map(({ listUuid, changes }) => ({ listUuid, changes: inverse(this.items.get(listUuid) ?? [], changes) }))
    put(job.parts); this.open++
    try { const seq = await this.linked(() => this.backend.change(job)); this.changed(); return seq } catch (error) { put(back); job.parts.forEach((p) => this.stale.add(p.listUuid)); throw error } finally { if (!--this.open) { const again = [...this.stale]; this.stale.clear(); again.forEach((id) => void this.loadList(id)) } }
  }

  // Bring! neu verbinden: das Blatt geht auf, danach geht es ohne neue Eingabe weiter
  asking: ((done: boolean) => void) | undefined
  askBring(): Promise<boolean> {
    if (!this.backend.account) return Promise.resolve(false)
    this.answer ??= new Promise<boolean>((done) => { this.asking = done; this.changed() }).finally(() => { this.asking = undefined; this.answer = undefined; this.changed() })
    return this.answer
  }
  private answer: Promise<boolean> | undefined // fragen mehrere zugleich, teilen sie sich eine Antwort
  async linked<T>(work: () => Promise<T>): Promise<T> { try { return await work() } catch (error) { if ((error as { kind?: string }).kind !== 'expired' || !(await this.askBring())) throw error; return work() } }

  // Dazu, was in Bring! direkt geändert wurde. Personen erkennt man dort nur am Profilbild
  direct: Direct[] = []
  async loadDirect(): Promise<void> {
    const got = await Promise.all(this.lists.map((l) => this.backend.activity(l.listUuid).catch(() => []))), who = (by: string) => this.members.find((m) => m.photo?.endsWith(`/${by}`))?.id ?? ''
    this.direct = got.flat().map((d) => ({ type: d.type, by: who(d.by), at: d.at, items: d.items.map((i) => this.catalog.label(i.itemId)) })); this.changed()
  }
  get bundles() { return this.view('bundles', () => bundle(withDirect(this.history, this.direct))) }
  member(id?: string) { return this.members.find((m) => m.id === id) }
}

export const store = new Store()
export const useStore = () => { useSyncExternalStore(store.subscribe, store.snapshot); return store }
export const newId = () => crypto.randomUUID().slice(0, 12)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
