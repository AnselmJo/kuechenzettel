// Ein Haushalt: Daten, Live-Abgleich, Protokoll und Übergabe an Bring!.
// Alles läuft durch eine einzige Funktion: apply().
import { DurableObject } from 'cloudflare:workers'
import type { Area, HistoryRow } from '../core/bundles.ts'
import { bookSent, type Need, type SentRow } from '../core/demand.ts'
import { inverse, moveBooks, planChange, type ListPart } from '../core/lists.ts'
import { MAX_FIELDS, MAX_RECORDS, problemWith } from '../core/model.ts'
import { reconcile, type Written } from '../core/reconcile.ts'
import type { BringChange, BringItem } from '../core/types.ts'
import type { Change, Member, RecordRow, ServerMessage } from '../core/sync.ts'
import { random, sha256 } from './crypto.ts'
import type { Outcome } from './person.ts'
import { HOUSEHOLD_SCHEMA } from './schema.ts'
import type { Env } from './worker.ts'

interface Who { id: string; name: string; photo?: string }
interface Touched { type: string; id: string; before: string | null; after: string | null } // type 'list': von Hand auf einer Bring!-Liste geändert, before ist der Weg zurück
type Row = { type: string; id: string; data: string; version: number; deleted: number }
interface SentBook { rows: SentRow[]; written: Written[] }

// Grenzen, die im Alltag niemand merkt. Ohne sie könnte ein einzelnes Mitglied den Speicher füllen oder das Gratis-Kontingent verbrauchen
const PER_DAY = 4000 // je Person: Datensätze, dazu 1 je Änderung und je 2000 Zeichen
const MAX_DATA = 9_000_000 // Zeichen im Haushalt, so passt die Sicherung immer wieder hinein
const MAX_HISTORY = 30_000_000 // Zeichen im Verlauf
const MAX_SOCKETS = 8 // je Person
export const TOO_MUCH = 'Heute wurde sehr viel geändert. Morgen geht es weiter.'
const busy = { ok: false, kind: 'busy', message: TOO_MUCH } as const

interface Changed { seq: number; note?: string } // note: angekommen, aber etwas fehlt

export class Household extends DurableObject<Env> {
  private queue: Promise<unknown> = Promise.resolve()
  private ready = false
  private size: number | undefined // Zeichen in records, beim ersten Bedarf gezählt
  private sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    // Beim Nachsehen, ob es einen Haushalt gibt, nichts anlegen
    this.ready = this.sql.exec("select 1 from sqlite_master where type = 'table' and name = 'meta'").toArray().length > 0
    if (this.ready) this.sql.exec(HOUSEHOLD_SCHEMA)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  // ── Haushalt und Mitglieder ─────────────────────────────────────────────
  private get(key: string) { return this.sql.exec<{ value: string }>('select value from meta where key = ?', key).toArray()[0]?.value }
  private set(key: string, value: string) { this.sql.exec('insert into meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value', key, value) }

  info(): { name: string } | null { return this.ready && this.get('founded') ? { name: this.name() } : null }
  private name() { return String(this.read('setting', 'app')?.name ?? 'Zuhause') }
  role(personId: string): string | null { if (!this.ready) return null; return this.sql.exec<{ role: string }>('select role from members where person_id = ?', personId).toArray()[0]?.role ?? null }

  found(name: string, listUuid: string | null, who: Who): boolean {
    if (this.info()) return false
    this.sql.exec(HOUSEHOLD_SCHEMA)
    this.ready = true
    this.set('founded', new Date().toISOString())
    this.join(who, 'bring', 'owner')
    this.apply(who, { opId: crypto.randomUUID(), label: 'Haushalt gegründet', records: [{ type: 'setting', id: 'app', patch: { name, ...(listUuid && { lists: [listUuid], main: listUuid }) } }] })
    return true
  }

  // Gibt false zurück, wenn der Besitzer diese Person entfernt und seitdem nicht neu eingeladen hat.
  // Solange jemand entfernt ist, kommen Neue nur mit Einladung: sonst käme er mit einem zweiten Bring!-Konto wieder herein
  join(who: Who, via: 'bring' | 'link', role: 'owner' | 'member' = 'member', invitedAt = 0): boolean {
    if (this.role(who.id)) return true
    const out = this.sql.exec<{ at: number }>('select at from removed where person_id = ?', who.id).toArray()[0]
    if (out && invitedAt <= out.at) return false
    if (via === 'bring' && role !== 'owner' && this.sql.exec('select 1 from removed limit 1').toArray().length) return false
    if (this.members().length >= 30) return false
    this.sql.exec('delete from removed where person_id = ?', who.id)
    this.sql.exec('insert into members (person_id, name, photo, role, via, joined_at) values (?, ?, ?, ?, ?, ?)', who.id, who.name, who.photo ?? null, role, via, Date.now())
    this.broadcast({ t: 'members', members: this.members() })
    return true
  }

  members(): Member[] { return this.sql.exec<{ person_id: string; name: string; photo: string | null; role: string }>('select person_id, name, photo, role from members order by joined_at').toArray().map((m) => ({ id: m.person_id, name: m.name, role: m.role, ...(m.photo && { photo: m.photo }) })) }

  async removeMember(by: string, target: string): Promise<boolean> {
    if (by !== target && this.role(by) !== 'owner') return false
    const owners = this.members().filter((m) => m.role === 'owner')
    if (owners.length === 1 && owners[0]!.id === target && this.members().length > 1) return false // letzter Besitzer
    if (!this.role(target)) return false
    if (this.members().length === 1) { await this.clear(); return true } // Wer als Letzter geht, macht das Licht aus: sonst läse die Daten, wer später auf die Bring!-Liste kommt
    this.sql.exec('delete from members where person_id = ?', target)
    if (by !== target) {
      this.sql.exec('insert or replace into removed (person_id, at) values (?, ?)', target, Date.now())
      this.sql.exec('delete from invites') // alte Links wären sonst eine Hintertür
    }
    this.kick(target)
    this.broadcast({ t: 'members', members: this.members() })
    return true
  }

  // Offene Verbindungen trennen: einer Person, einer Anmeldung oder alle
  kick(whom?: string) {
    const text = JSON.stringify({ t: 'gone' } satisfies ServerMessage)
    for (const ws of this.ctx.getWebSockets(whom)) try { ws.send(text); ws.close(4003, 'kein Zugang mehr') } catch { /* schon zu */ }
  }

  async wipe(by: string): Promise<boolean> {
    if (this.role(by) !== 'owner') return false
    await this.clear()
    return true
  }
  private async clear() {
    this.kick()
    this.ready = false; this.size = undefined
    await this.ctx.storage.deleteAll()
  }

  // Zählt mit, was jemand heute schreibt. false: für heute ist es genug
  private spend(who: Who, records: number, chars = 0): boolean {
    const today = Math.floor(Date.now() / 86_400_000), key = `heute:${who.id}`, [day, used] = JSON.parse(this.get(key) ?? '[0,0]') as [number, number]
    const sum = (day === today ? used : 0) + 1 + records + Math.floor(chars / 2000)
    if (sum > PER_DAY) return false
    this.set(key, JSON.stringify([today, sum]))
    return true
  }
  private weight() { return (this.size ??= this.sql.exec<{ n: number }>('select coalesce(sum(length(data) + 100), 0) as n from records').one().n) }

  async invite(by: string, days = 3, uses = 5): Promise<string> {
    const secret = random(18)
    this.sql.exec('delete from invites where expires_at < ?', Date.now())
    this.sql.exec('delete from invites where hash in (select hash from invites order by created_at desc limit -1 offset 9)')
    this.sql.exec('insert into invites (hash, created_by, created_at, expires_at, uses_left) values (?, ?, ?, ?, ?)', await sha256(secret), by, Date.now(), Date.now() + days * 86_400_000, uses)
    return secret
  }
  dropInvites() { this.sql.exec('delete from invites') }
  // use: beim Beitritt zählt es, beim Ansehen nicht. Gibt zurück, wann eingeladen wurde
  async invited(secret: string, use = false): Promise<number | null> {
    if (!this.ready) return null
    const hash = await sha256(secret), row = this.sql.exec<{ created_at: number }>('select created_at from invites where hash = ? and expires_at > ? and uses_left > 0', hash, Date.now()).toArray()[0]
    if (row && use) this.sql.exec('update invites set uses_left = uses_left - 1 where hash = ?', hash)
    return row?.created_at ?? null
  }

  // ── Der eine Weg für alle Änderungen ────────────────────────────────────
  // hand: von Hand auf Bring!-Listen geändert. back: so geht es zurück
  apply(who: Who, change: Change, undoes?: number, hand?: { lists: string[]; back: ListPart[] }): number {
    const known = this.sql.exec<{ seq: number }>('select seq from changes where op_id = ?', change.opId).toArray()[0]
    if (known) return known.seq // dieselbe Änderung kam schon an
    const items = (change.items ?? []).slice(0, 60).map((i) => String(i).slice(0, 60))
    const { seq, rows } = this.ctx.storage.transactionSync(() => {
      const touched: Touched[] = hand ? [{ type: 'list', id: hand.lists.join(','), before: JSON.stringify(hand.back), after: null }] : []
      this.sql.exec('insert into changes (op_id, at, person_id, person_name, label, items, records) values (?, ?, ?, ?, ?, ?, ?)', change.opId, Date.now(), who.id, who.name, change.label.slice(0, 200), JSON.stringify(items), '[]')
      const seq = this.sql.exec<{ seq: number }>('select last_insert_rowid() as seq').one().seq
      const rows: Row[] = []
      for (const { type, id, patch } of change.records.slice(0, 500)) {
        const old = this.sql.exec<Row>('select type, id, data, version, deleted from records where type = ? and id = ?', type, id).toArray()[0]
        const before = old && !old.deleted ? old.data : null
        const merged = patch === null ? null : { ...(before ? (JSON.parse(before) as object) : {}), ...patch }
        if (merged) for (const [k, v] of Object.entries(merged)) if (v === null) delete (merged as Record<string, unknown>)[k]
        const after = merged && JSON.stringify(merged)
        this.sql.exec('insert into records (type, id, data, version, deleted) values (?, ?, ?, ?, ?) on conflict (type, id) do update set data = excluded.data, version = excluded.version, deleted = excluded.deleted', type, id, after ?? '{}', seq, after ? 0 : 1)
        if (this.size !== undefined) this.size += (after ?? '{}').length + 100 - (old ? old.data.length + 100 : 0)
        touched.push(type === 'sent' ? { type, id, before: null, after: null } : { type, id, before, after }) // Übergaben nimmt undoSend() zurück
        rows.push({ type, id, data: after ?? '{}', version: seq, deleted: after ? 0 : 1 })
      }
      this.sql.exec('update changes set records = ? where seq = ?', JSON.stringify(touched), seq)
      if (undoes) this.sql.exec('update changes set undone_by = ? where seq = ?', seq, undoes)
      return { seq, rows }
    })
    if (seq % 20 === 0) { // Verlauf nicht endlos, weder in Zeilen noch in Zeichen
      this.sql.exec('delete from changes where seq <= ?', seq - 3000)
      this.sql.exec('delete from changes where seq <= (select max(seq) from (select seq, sum(length(records)) over (order by seq desc) as total from changes) where total > ?)', MAX_HISTORY)
    }
    const row = this.history(1, seq)[0]!
    this.broadcast({ t: 'changed', seq, opId: change.opId, row, records: rows.map(toRecord), lists: hand?.lists ?? rows.filter((r) => r.type === 'sent').map((r) => r.id) })
    return seq
  }

  // Rückgängig: nur Felder zurücksetzen, die seitdem niemand geändert hat
  undo(who: Who, seq: number): boolean {
    const row = this.sql.exec<{ label: string; records: string; undone_by: number | null }>('select label, records, undone_by from changes where seq = ?', seq).toArray()[0]
    if (!row || row.undone_by) return false
    const records = (JSON.parse(row.records) as Touched[]).reverse().flatMap(({ type, id, before, after }): Change['records'] => {
      if (type === 'sent' || type === 'list') return [] // Bring! macht undoSend() und undoLists()
      if (before === null) return [{ type, id, patch: null }]
      const was = JSON.parse(before) as Record<string, unknown>
      if (after === null) return [{ type, id, patch: was }]
      const then = JSON.parse(after) as Record<string, unknown>
      const now = this.read(type, id) ?? {}
      const patch: Record<string, unknown> = {}
      for (const key of new Set([...Object.keys(was), ...Object.keys(then)])) {
        const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
        if (!same(was[key], then[key]) && same(now[key], then[key])) patch[key] = was[key] ?? null
      }
      return [{ type, id, patch }]
    })
    if (!records.length || !this.spend(who, records.length)) return false
    this.apply(who, { opId: `undo-${seq}`, label: `Rückgängig: ${row.label}`, records }, seq)
    return true
  }

  private read(type: string, id: string): Record<string, unknown> | undefined {
    const row = this.sql.exec<Row>('select type, id, data, version, deleted from records where type = ? and id = ? and deleted = 0', type, id).toArray()[0]
    return row && (JSON.parse(row.data) as Record<string, unknown>)
  }

  // Änderung vom Handy: erst prüfen, dann übernehmen
  change(who: Who, change: Change, chars: number): string | undefined {
    if (typeof change?.opId !== 'string' || !/^[\w-]{1,64}$/.test(change.opId) || change.opId.startsWith('undo-') || typeof change.label !== 'string') return 'Aufbau'
    if (change.items !== undefined && !Array.isArray(change.items)) return 'Aufbau'
    const wrong = problemWith(change.records)
    if (wrong) return wrong
    if (this.sql.exec('select 1 from changes where op_id = ?', change.opId).toArray().length) return undefined // kam schon an
    if (change.records.some((r) => r.patch !== null) && this.weight() + chars > MAX_DATA) return 'der Speicher ist voll'
    if (change.records.some((r) => r.type === 'setting' && r.patch && Object.keys({ ...this.read(r.type, r.id), ...r.patch }).length > MAX_FIELDS)) return 'zu viele Einstellungen'
    if (!this.spend(who, change.records.length, chars)) return TOO_MUCH
    this.apply(who, change)
    return undefined
  }

  since(version: number): ServerMessage {
    const rows = this.sql.exec<Row>('select type, id, data, version, deleted from records where version > ? order by version', version).toArray()
    const last = this.sql.exec<{ v: number | null }>('select max(seq) as v from changes').one().v ?? 0
    return { t: 'state', version: last, name: this.name(), members: this.members(), records: rows.map(toRecord) }
  }

  // Neueste zuerst. Zurückgenommenes steht als durchgestrichene Zeile da, nicht noch einmal extra. only: nur dieser eine Eintrag
  history(limit = 100, only?: number): HistoryRow[] {
    const area = (records: Touched[]): Area => { const t = records[0]?.type; return t === 'sent' ? 'bring' : t === 'list' || t === 'plan' || t === 'recipe' || t === 'pantry' ? t : 'other' }
    const columns = 'select seq, op_id, at, person_id, label, items, records, undone_by from changes'
    type Line = { seq: number; op_id: string; at: number; person_id: string; label: string; items: string; records: string; undone_by: number | null }
    const rows = only ? this.sql.exec<Line>(`${columns} where seq = ?`, only) : this.sql.exec<Line>(`${columns} where op_id not like 'undo-%' order by seq desc limit ?`, Math.min(limit, 500))
    return rows.toArray().map((r) => {
      const records = JSON.parse(r.records) as Touched[], list = records[0]?.type === 'sent' ? records[0].id : undefined, last = list !== undefined && this.read('sent', list)?.sendId === r.op_id
      return { seq: r.seq, at: r.at, by: r.person_id, label: r.label, items: JSON.parse(r.items) as string[], area: area(records), undone: r.undone_by !== null, canUndo: r.undone_by === null && (last || records.some((t) => t.type !== 'sent')), ...(last && { send: { list, id: r.op_id } }) }
    })
  }

  // ── Übergabe an Bring! ──────────────────────────────────────────────────
  // Ein Aufruf erledigt alles: Liste lesen, abgleichen, senden, verbuchen.
  // Nacheinander, damit zwei Handys nichts doppelt schicken.
  send(who: Who, account: string, job: { sendId: string; listUuid: string; needs: Need[]; removed: string[]; ledger: number; showDishes: boolean }): Promise<Outcome<{ added: number; updated: number; removed: number; seq: number; note?: string }>> {
    return this.locked(async () => {
      const seen = this.sql.exec<{ seq: number }>('select seq from changes where op_id = ?', job.sendId).toArray()[0]
      if (seen) return { ok: true, value: { added: 0, updated: 0, removed: 0, seq: seen.seq } }
      const version = this.sql.exec<{ version: number }>("select version from records where type = 'sent' and id = ?", job.listUuid).toArray()[0]?.version ?? 0
      // Jemand anderes hat gerade gesendet: Handy rechnet mit frischem Stand neu
      if (version !== job.ledger) return { ok: false, kind: 'stale', message: 'Gerade hat schon jemand gesendet.' }
      if (!this.spend(who, job.needs.length, JSON.stringify(job).length)) return busy
      const book = (this.read('sent', job.listUuid) as unknown as SentBook | undefined) ?? { rows: [], written: [] }
      const person = this.env.PERSON.get(this.env.PERSON.idFromName(account))
      const state = (await person.bringRead(job.listUuid)) as Outcome<{ purchase: BringItem[] }>
      if (!state.ok) return state
      const plan = reconcile({ needs: job.needs, purchase: state.value.purchase, written: book.written, showDishes: job.showDishes })
      let note = '' // Artikel stehen auf der Liste, nur die Markierung fehlt: das ist gesendet, aber nicht verschwiegen
      if (plan.changes.length) {
        const sent = (await person.bringSend(job.listUuid, plan.changes)) as Outcome<number>
        if (!sent.ok) { if (sent.kind !== 'marks') return sent; note = sent.message }
      }
      const done = job.needs.filter((n) => n.checked)
      const seq = this.apply(who, {
        opId: job.sendId, label: `${done.length} an Bring! gesendet`, items: done.map((n) => n.name),
        records: [{ type: 'sent', id: job.listUuid, patch: { rows: bookSent(book.rows, done, job.removed), written: plan.written, undo: plan.undo, before: { rows: book.rows, written: book.written }, sendId: job.sendId } }],
      })
      return { ok: true, value: { added: plan.added, updated: plan.updated, removed: plan.removed, seq, ...(note && { note }) } }
    })
  }

  // Die letzte Übergabe zurücknehmen
  undoSend(who: Who, account: string, listUuid: string, sendId: string): Promise<Outcome<number>> {
    return this.locked(async () => {
      const book = this.read('sent', listUuid) as unknown as (SentBook & { undo?: BringChange[]; before?: SentBook; sendId?: string }) | undefined
      if (!book?.undo || !book.before || book.sendId !== sendId) return { ok: false, kind: 'rejected', message: 'Das lässt sich nicht mehr zurücknehmen.' }
      const person = this.env.PERSON.get(this.env.PERSON.idFromName(account))
      const sent = (await person.bringSend(listUuid, book.undo)) as Outcome<number>
      if (!sent.ok) return sent
      const of = this.sql.exec<{ seq: number }>('select seq from changes where op_id = ?', sendId).toArray()[0]?.seq
      return { ok: true, value: this.apply(who, { opId: `undo-${sendId}`, label: 'Übergabe an Bring! zurückgenommen', records: [{ type: 'sent', id: listUuid, patch: { rows: book.before.rows, written: book.before.written, undo: null, before: null, sendId: null } }] }, of) }
    })
  }

  // Von Hand auf den Listen: abhaken, Menge, Markierung, verschieben, leeren. Wie send(): nacheinander, gegen den frischen Stand, mit Rückweg
  changeLists(who: Who, account: string, job: { opId: string; label: string; items: string[]; parts: ListPart[] }): Promise<Outcome<Changed>> {
    return this.locked(async () => {
      const seen = this.sql.exec<{ seq: number }>('select seq from changes where op_id = ?', job.opId).toArray()[0]
      if (seen) return { ok: true, value: { seq: seen.seq } }
      return this.spend(who, job.parts.reduce((n, p) => n + p.changes.length, 0)) ? this.onLists(who, account, job) : busy
    })
  }
  undoLists(who: Who, account: string, seq: number): Promise<Outcome<Changed>> {
    return this.locked(async () => {
      const row = this.sql.exec<{ label: string; items: string; records: string; undone_by: number | null }>('select label, items, records, undone_by from changes where seq = ?', seq).toArray()[0]
      const was = row && (JSON.parse(row.records) as Touched[]).find((t) => t.type === 'list')
      if (!row || !was || row.undone_by) return { ok: false, kind: 'rejected', message: 'Das lässt sich nicht mehr zurücknehmen.' }
      if (!this.spend(who, 1)) return busy
      return this.onLists(who, account, { opId: `undo-${seq}`, label: `Rückgängig: ${row.label}`, items: JSON.parse(row.items) as string[], parts: JSON.parse(was.before!) as ListPart[] }, seq)
    })
  }
  private async onLists(who: Who, account: string, job: { opId: string; label: string; items: string[]; parts: ListPart[] }, undoes?: number): Promise<Outcome<Changed>> {
    const person = this.env.PERSON.get(this.env.PERSON.idFromName(account)), lists = [...new Set(job.parts.map((p) => p.listUuid))], now = new Map<string, BringItem[]>()
    for (const id of lists) {
      const state = (await person.bringRead(id)) as Outcome<{ purchase: BringItem[] }>
      if (!state.ok) return state
      now.set(id, state.value.purchase)
    }
    const plan = planChange(job.parts, (id) => now.get(id)!, undoes !== undefined)
    if (plan.gone.length) return { ok: false, kind: 'gone', message: 'Das hat gerade schon jemand abgehakt.' }
    const done: ListPart[] = []
    let note = ''
    for (const part of plan.parts) {
      const sent = (await person.bringSend(part.listUuid, part.changes)) as Outcome<number>
      if (!sent.ok && sent.kind === 'marks') note = sent.message // die Artikel stehen schon, nur die Markierung fehlt
      if (sent.ok || sent.kind === 'marks') { done.push(part); continue }
      // Beim Verschieben klappte nur die erste Hälfte: wieder zurück, sonst stünde der Artikel auf beiden Listen
      for (const d of done) await person.bringSend(d.listUuid, inverse(now.get(d.listUuid)!, d.changes))
      return sent
    }
    const books = [...moveBooks(plan.parts, (id) => (this.read('sent', id) as unknown as SentBook | undefined) ?? { rows: [], written: [] })].filter(([id, book]) => JSON.stringify(book.rows) !== JSON.stringify((this.read('sent', id) as unknown as SentBook | undefined)?.rows ?? []))
    // Ist der Vermerk umgezogen, passt das Zurücknehmen der letzten Übergabe nicht mehr
    const records = books.map(([id, book]) => ({ type: 'sent', id, patch: { rows: book.rows, written: book.written, undo: null, before: null, sendId: null } }))
    return { ok: true, value: { seq: this.apply(who, { opId: job.opId, label: job.label, items: job.items, records }, undoes, { lists, back: plan.back }), ...(note && { note }) } }
  }

  private locked<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work)
    this.queue = run.catch(() => undefined)
    return run
  }

  // ── Bilder, Import-Seiten, Sicherung ────────────────────────────────────
  putImage(who: Who, id: string, mime: string, bytes: ArrayBuffer): boolean {
    if (!this.spend(who, 20)) return false
    if (this.getImage(id)) return true // Bilder ändern sich nie, ein neues Foto bekommt eine neue Kennung. Sonst ließe sich eins unbemerkt austauschen
    const full = () => this.sql.exec<{ n: number }>('select count(*) as n from images').one().n >= 500
    if (full()) this.sweepImages()
    if (full()) return false
    this.sql.exec('insert into images (id, mime, bytes) values (?, ?, ?)', id, mime, bytes)
    return true
  }
  // Ersetzte Fotos gehen erst, wenn der Platz fehlt und auch der Verlauf sie nicht mehr zurückholen könnte. Die letzten stehen vielleicht noch in keinem Rezept
  private sweepImages() {
    const used = new Set<string>() // Zeile für Zeile, der ganze Verlauf auf einmal wäre zu groß
    for (const { text } of this.sql.exec<{ text: string }>("select data as text from records where type = 'recipe' and data like '%/api/bild/%' union all select records as text from changes where records like '%/api/bild/%'")) for (const m of text.matchAll(/\/api\/bild\/([\w-]{8,64})/g)) used.add(m[1]!)
    for (const { id } of this.sql.exec<{ id: string }>('select id from images order by rowid desc limit -1 offset 5').toArray()) if (!used.has(id)) this.sql.exec('delete from images where id = ?', id)
  }
  getImage(id: string) { return this.sql.exec<{ mime: string; bytes: ArrayBuffer }>('select mime, bytes from images where id = ?', id).toArray()[0] ?? null }
  putPage(who: Who, html: string): string | null {
    if (!this.spend(who, 20)) return null
    const token = random(18)
    this.sql.exec('delete from pages where expires_at < ? or token in (select token from pages order by expires_at desc limit -1 offset 19)', Date.now())
    this.sql.exec('insert into pages (token, html, expires_at) values (?, ?, ?)', token, html, Date.now() + 3_600_000)
    return token
  }
  getPage(token: string) { return !this.ready ? null : this.sql.exec<{ html: string }>('select html from pages where token = ? and expires_at > ?', token, Date.now()).toArray()[0]?.html ?? null }
  backup() { return { app: 'kuechenzettel', format: 1, at: new Date().toISOString(), name: this.name(), records: (this.since(0) as Extract<ServerMessage, { t: 'state' }>).records.filter((r) => !r.deleted && r.type !== 'sent') } }
  // Nur der Besitzer. Ergänzt und überschreibt, löscht nichts. Alles läuft durch dieselbe Prüfung wie jede Änderung
  restore(who: Who, records: { type: string; id: string; data: Record<string, unknown> }[]): string | undefined {
    if (this.role(who.id) !== 'owner') return 'Recht'
    if (records.length > 20_000) return 'Umfang'
    if (this.weight() + JSON.stringify(records).length > 2 * MAX_DATA) return 'Umfang' // doppelt, weil meist dasselbe noch einmal kommt
    const patches = records.map(({ type, id, data }) => ({ type, id, patch: data }))
    for (let i = 0; i < patches.length; i += MAX_RECORDS) { const wrong = problemWith(patches.slice(i, i + MAX_RECORDS)); if (wrong) return wrong }
    for (let i = 0; i < patches.length; i += MAX_RECORDS) this.apply(who, { opId: crypto.randomUUID(), label: 'Sicherung eingespielt', records: patches.slice(i, i + MAX_RECORDS) })
    return undefined
  }

  // ── Live-Verbindung ─────────────────────────────────────────────────────
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const who: Who = { id: request.headers.get('x-person')!, name: decodeURIComponent(request.headers.get('x-name')!) }
    if (!this.role(who.id)) return new Response(null, { status: 403 }) // gerade eben entfernt
    // Eine Person kann nicht alle Plätze belegen: die älteste Verbindung macht der neuen Platz
    const since = (ws: WebSocket) => (ws.deserializeAttachment() as { at: number }).at, mine = this.ctx.getWebSockets(who.id).filter((ws) => ws.readyState === 1).sort((a, b) => since(a) - since(b))
    for (const ws of mine.slice(0, Math.max(0, mine.length - MAX_SOCKETS + 1))) try { ws.send(JSON.stringify({ t: 'elsewhere' } satisfies ServerMessage)); ws.close(4008, 'zu viele Verbindungen') } catch { /* schon zu */ }
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]
    this.ctx.acceptWebSocket(server, [who.id, request.headers.get('x-session')!])
    server.serializeAttachment({ ...who, at: Date.now() })
    server.send(JSON.stringify(this.since(Number(url.searchParams.get('since')) || 0)))
    return new Response(null, { status: 101, webSocket: client })
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== 'string' || message.length > 500_000) return ws.close(1009, 'zu groß')
    const who = ws.deserializeAttachment() as Who
    if (!this.role(who.id)) return ws.close(4003, 'entfernt')
    let opId: string | undefined
    try {
      const m = JSON.parse(message) as { t: 'do'; change: Change } | { t: 'undo'; seq: number; opId?: string }, ok = (seq: number) => { if (opId) ws.send(JSON.stringify({ t: 'ok', opId, seq } satisfies ServerMessage)) }
      // "sent" steht nicht im Modell, das schreibt nur der Server selbst
      if (m.t === 'do') {
        if (typeof m.change?.opId === 'string') opId = m.change.opId.slice(0, 64)
        const wrong = this.change(who, m.change, message.length)
        if (!wrong) ok(this.sql.exec<{ seq: number }>('select seq from changes where op_id = ?', m.change.opId).one().seq)
        else ws.send(JSON.stringify({ t: 'error', message: wrong === TOO_MUCH ? wrong : `Änderung abgelehnt (${wrong})`, ...(opId && { opId }) } satisfies ServerMessage))
      } else if (m.t === 'undo' && Number.isSafeInteger(m.seq)) {
        if (typeof m.opId === 'string') opId = m.opId.slice(0, 64)
        const known = this.sql.exec<{ seq: number }>('select seq from changes where op_id = ?', `undo-${m.seq}`).toArray().length > 0
        if (known || this.undo(who, m.seq)) ok(m.seq)
        else ws.send(JSON.stringify({ t: 'error', message: 'Das lässt sich nicht mehr zurücknehmen.', ...(opId && { opId }) } satisfies ServerMessage))
      }
    } catch { ws.send(JSON.stringify({ t: 'error', message: 'Änderung nicht verstanden', ...(opId && { opId }) } satisfies ServerMessage)) }
  }
  override webSocketClose(ws: WebSocket, code: number) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code) } catch { /* schon zu */ } }

  private broadcast(message: ServerMessage) {
    const text = JSON.stringify(message)
    for (const ws of this.ctx.getWebSockets()) try { ws.send(text) } catch { /* Verbindung weg, holt sich den Stand beim nächsten Mal */ }
  }
}

const toRecord = (r: Row): RecordRow => ({ type: r.type, id: r.id, version: r.version, data: r.deleted ? null : (JSON.parse(r.data) as Record<string, unknown>), deleted: Boolean(r.deleted) })
