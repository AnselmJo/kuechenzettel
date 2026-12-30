// Verbindung zum echten Server: Anmelden, Live-Abgleich, Warteschlange, Bring!.
import { createCatalog } from '../bring/catalog.ts'
import type { HistoryRow } from '../core/bundles.ts'
import type { List } from '../core/lists.ts'
import type { ClientMessage, ServerMessage } from '../core/sync.ts'
import type { BringItem, Recipe } from '../core/types.ts'
import { store, type Account, type Backend, type Entry, type ListJob, type Pending, type SendJob } from './store.ts'

export class ApiError extends Error { status: number; kind: string; constructor(status: number, message: string, kind: string) { super(message); this.status = status; this.kind = kind } }
export interface Me { id: string; name: string; photo?: string; bring: boolean; households: { key: string; name: string }[] }

let home = ''
export async function api<T = unknown>(method: 'GET' | 'POST', path: string, data?: unknown): Promise<T> {
  const at = `${path}${home ? `${path.includes('?') ? '&' : '?'}h=${encodeURIComponent(home)}` : ''}`
  const res = await fetch(at, { method, ...(method === 'POST' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data ?? {}) }) })
  const got = (await res.json().catch(() => ({}))) as T & { message?: string; kind?: string }
  if (!res.ok) throw new ApiError(res.status, got.message ?? 'Das hat gerade nicht geklappt.', got.kind ?? 'error')
  return got
}

// Was auf dem Gerät bleibt: welcher Haushalt, und Änderungen, die noch nicht angekommen sind
export const keep = (key: string, value?: string) => { try { if (value === undefined) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* privater Modus */ } }
export const kept = (key: string) => { try { return localStorage.getItem(key) ?? undefined } catch { return undefined } }
export const lastHome = () => kept('haushalt')

const QUIET = 25_000, PAUSES = [500, 1000, 2000, 5000, 10_000, 20_000]

export class Live implements Backend {
  me: Me
  account: Account
  private leave: (why?: string) => void // zurück zur Anmeldung
  private ws: WebSocket | undefined
  private seen = 0; private tries = 0; private closed = false
  private sent = new Set<string>() // auf dieser Verbindung schon verschickt
  private timer: ReturnType<typeof setTimeout> | undefined; private pulse: ReturnType<typeof setInterval> | undefined; private heard = 0
  private waiting: (() => void)[] = []

  constructor(me: Me, key: string, leave: (why?: string) => void) {
    this.me = me; this.leave = leave; home = key; keep('haushalt', key)
    this.account = this.makeAccount()
    store.backend = this
    store.pending = this.restoreQueue()
    store.rebuild()
  }

  // ── Live-Verbindung ───────────────────────────────────────────────────────
  // Fertig, sobald der erste Stand da ist
  open(): Promise<void> {
    addEventListener('online', this.wake); document.addEventListener('visibilitychange', this.wake)
    this.connect()
    return this.sync()
  }
  sync(): Promise<void> { return new Promise((done) => { this.waiting.push(done); if (this.ws?.readyState === 1 && this.seen) this.connect() }) }
  private wake = () => { if (document.visibilityState === 'visible' && (this.ws?.readyState !== 1 || Date.now() - this.heard > QUIET * 2)) { this.tries = 0; this.connect() } }

  private connect() {
    if (this.closed) return
    clearTimeout(this.timer); clearInterval(this.pulse)
    if (this.ws) { this.ws.onclose = null; this.ws.onmessage = null; this.ws.close() }
    this.sent.clear()
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live?since=${this.seen}&h=${encodeURIComponent(home)}`)
    ws.onmessage = (e) => { this.heard = Date.now(); if (e.data !== 'pong') this.hear(JSON.parse(String(e.data)) as ServerMessage) }
    ws.onclose = (e) => { clearInterval(this.pulse); if (e.code === 4003) return this.gone(); void this.again() }
    this.pulse = setInterval(() => { if (Date.now() - this.heard > QUIET * 2) this.connect(); else if (ws.readyState === 1) ws.send('ping') }, QUIET)
  }
  // Ab- und austreten: die Verbindung schweigt zuerst, sonst meldet der Server schneller „kein Zugang mehr“ als der eigene Weg
  private async farewell(work: () => Promise<unknown>, why?: string) {
    if (this.ws) { this.ws.onclose = null; this.ws.onmessage = null }
    try { await work() } catch (error) { this.connect(); throw error }
    this.end(); this.leave(why)
  }
  private async again() {
    if (this.closed) return
    const pause = PAUSES[Math.min(this.tries++, PAUSES.length - 1)]!
    if (this.tries > 1 && !store.offline) { store.offline = true; store.changed() }
    // Der Browser verrät nicht, warum es nicht klappt. Abgemeldet oder entfernt sagt nur der normale Weg
    if (this.tries === 2 || this.tries % 5 === 0) try { const me = await api<Me>('GET', '/api/ich'); if (!me.households.some((h) => h.key === home)) return this.gone() } catch (error) { if ((error as ApiError).status === 401) return this.gone('Bitte melde dich neu an.') }
    this.timer = setTimeout(() => this.connect(), pause)
  }

  private hear(m: ServerMessage) {
    switch (m.t) {
      case 'state': {
        store.members = m.members; store.offline = false; this.tries = 0
        store.receive(m.records, this.seen === 0); this.seen = Math.max(this.seen, m.version)
        void this.loadHistory(); this.flush()
        this.waiting.splice(0).forEach((done) => done())
        break
      }
      case 'changed': {
        this.seen = Math.max(this.seen, m.seq)
        store.receive(m.records); store.noted(m.row, m.opId)
        const at = Date.now()
        // Wer selbst geändert hat, lädt die Liste ohnehin gleich
        if (m.lists.length) setTimeout(() => { for (const id of m.lists) if ((store.loadedAt.get(id) ?? 0) < at && store.lists.some((l) => l.listUuid === id)) void store.loadList(id) }, 500)
        break
      }
      case 'ok': store.settle(m.opId, m.seq); this.keepQueue(); this.flush(); break
      case 'error': if (m.opId) { store.reject(m.opId, m.message); this.keepQueue(); this.flush() } else store.say(m.message, 'bad'); break
      case 'members': store.members = m.members; store.changed(); break
      case 'gone': this.gone(); break
      // Zu viele offene Fenster: dieses ruht, bis man es wieder ansieht. Sonst verdrängten sie sich gegenseitig
      case 'elsewhere': this.ws!.onclose = null; clearInterval(this.pulse); store.offline = true; store.changed(); break
    }
  }
  // Der Aufruf danach lässt den Server auch bei der Person aufräumen, sonst stünde der Haushalt dort noch
  private gone(why = 'Du hast keinen Zugang mehr zu diesem Haushalt.') { const key = home; this.end(); void fetch(`/api/protokoll?h=${encodeURIComponent(key)}`).catch(() => {}).finally(() => this.leave(why)) }
  // Verbindung beenden und alles vom Gerät nehmen
  end() {
    this.closed = true; clearTimeout(this.timer); clearInterval(this.pulse)
    removeEventListener('online', this.wake); document.removeEventListener('visibilitychange', this.wake)
    if (this.ws) { this.ws.onclose = null; this.ws.onmessage = null; this.ws.close() }
    keep('haushalt'); keep('ausstehend'); home = ''
    store.pending = []; store.history = []; store.direct = []; store.members = []; store.lists = []; store.items.clear(); store.loadedAt.clear(); store.offline = false; store.trouble = ''; store.unlinked = false
    store.receive([], true)
  }
  private async loadHistory() {
    try {
      const rows = await api<HistoryRow[]>('GET', '/api/protokoll'), known = new Map(store.history.map((h) => [h.seq, h]))
      store.history = [...store.history.filter((h) => h.seq < 0), ...rows.map((r): Entry => ({ ...known.get(r.seq), ...r }))]
      store.changed()
    } catch { /* der Verlauf ist kein Grund zu stören */ }
  }

  // ── Warteschlange ─────────────────────────────────────────────────────────
  push() { this.keepQueue(); this.flush() }
  // Der Reihe nach. Ein „Zurück“ wartet, bis die Änderung davor ihre Nummer hat
  private flush() {
    if (this.ws?.readyState !== 1 || !this.seen) return
    for (const p of store.pending) {
      if (this.sent.has(p.opId)) continue
      if (p.undo && p.undo.seq < 0) break
      this.sent.add(p.opId)
      this.ws.send(JSON.stringify((p.undo ? { t: 'undo', seq: p.undo.seq, opId: p.opId } : { t: 'do', change: { opId: p.opId, label: p.label, ...(p.items && { items: p.items }), records: p.records } }) satisfies ClientMessage))
    }
  }
  private keepQueue() { keep('ausstehend', store.pending.length ? JSON.stringify({ home, list: store.pending.map(({ undo, ...p }) => ({ ...p, ...(undo && { undo: { seq: undo.seq, opId: undo.opId } }) })) }) : undefined) }
  private restoreQueue(): Pending[] { try { const q = JSON.parse(kept('ausstehend') ?? '') as { home: string; list: Pending[] }; return q.home === home ? q.list.filter((p) => !p.undo || p.undo.seq > 0) : [] } catch { return [] } }

  // ── Bring! ────────────────────────────────────────────────────────────────
  async lists() { return this.account.bring ? api<List[]>('GET', '/api/bring/listen') : [] }
  async readList(id: string) { return (await api<{ purchase: BringItem[] }>('GET', `/api/bring/liste?id=${encodeURIComponent(id)}`)).purchase }
  activity(id: string) { return api<Awaited<ReturnType<Backend['activity']>>>('GET', `/api/bring/verlauf?id=${encodeURIComponent(id)}`) }
  async change({ label, items, parts, undoes }: ListJob) {
    const { seq, note } = await (undoes === undefined ? api<{ seq: number; note?: string }>('POST', '/api/bring/aendern', { opId: crypto.randomUUID(), label, items, parts }) : api<{ seq: number; note?: string }>('POST', '/api/bring/aendern/zurueck', { seq: undoes }))
    if (note) store.say(note, 'bad')
    return seq
  }
  send(job: SendJob) { return api<{ seq: number; note?: string }>('POST', '/api/bring/senden', job) }
  async undoSend(listUuid: string, sendId: string) { await api('POST', '/api/bring/zuruecknehmen', { listUuid, sendId }) }
  readRecipe(url: string) { return api<Recipe>('GET', `/api/rezept?url=${encodeURIComponent(url)}`) }
  async putImage(image: Blob) {
    const res = await fetch(`/api/bild/${crypto.randomUUID()}?h=${encodeURIComponent(home)}`, { method: 'PUT', body: image }), got = (await res.json().catch(() => ({}))) as { url?: string; message?: string }
    if (!res.ok || !got.url) throw new ApiError(res.status, got.message ?? 'Das Foto ließ sich nicht speichern.', 'error')
    return got.url
  }
  async loadCatalog() { try { store.catalog = createCatalog(await api<Record<string, string>>('GET', '/api/artikel')); store.changed() } catch { /* Grundstock reicht */ } }

  // ── Konto und Haushalt ────────────────────────────────────────────────────
  private makeAccount(): Account {
    const { me } = this
    const account: Account = {
      bring: me.bring, households: me.households, home,
      switchTo: (key) => { this.end(); keep('haushalt', key); this.leave() },
      invite: async () => (await api<{ url: string }>('POST', '/api/einladung')).url,
      dropInvites: async () => { await api('POST', '/api/einladung/widerrufen') },
      remove: async (id) => { const work = () => api('POST', '/api/mitglied/entfernen', { id }); if (id === me.id) await this.farewell(work); else await work() },
      // Wer als Gast dabei ist, bekommt mit Bring! einen eigenen Zugang. Die Einladung nimmt ihn gleich wieder in diesen Haushalt mit
      connectBring: async (email, password) => {
        const invite = account.bring ? undefined : (await account.invite()).split('#')[1]
        const { lists } = await api<{ lists: List[] }>('POST', '/api/anmelden', { email, password, ...(invite && { invite }) }), now = await api<Me>('GET', '/api/ich')
        if (now.id !== me.id) { const key = home; this.end(); keep('haushalt', key); return this.leave() }
        account.bring = true; store.lists = lists; await store.loadLists()
      },
      official: async (needs, title) => (await api<{ url: string }>('POST', '/api/bring/offiziell', { needs, title })).url,
      forgetBring: async () => { await api('POST', '/api/bring/trennen'); account.bring = false; store.items.clear(); store.lists = []; store.changed() },
      signOut: (all) => this.farewell(() => api('POST', '/api/abmelden', { all })),
      backup: async () => new Blob([JSON.stringify(await api('GET', '/api/sicherung'))], { type: 'application/json' }),
      restore: async (file) => { await api('POST', '/api/sicherung', file) },
      deleteAccount: () => this.farewell(() => api('POST', '/api/konto/loeschen'), 'Dein Konto ist gelöscht.'),
      deleteHousehold: () => this.farewell(() => api('POST', '/api/haushalt/loeschen'), 'Der Haushalt ist gelöscht.'),
    }
    return account
  }
}
