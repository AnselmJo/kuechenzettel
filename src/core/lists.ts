// Mehrere Einkaufslisten: Artikel mit fester Liste gehen dorthin, alles andere auf die gewählte.
import type { Need, SentRow } from './demand.ts'
import { nameKey } from './names.ts'
import type { Written } from './reconcile.ts'
import { SPEC_MAX } from './spec.ts'
import type { BringChange, BringItem } from './types.ts'

export interface List { listUuid: string; name: string }
export interface ListPart { listUuid: string; changes: BringChange[] }
export interface Book { rows: SentRow[]; written: Written[] } // was wir auf eine Liste gebracht haben
type Assign = Record<string, string> // Artikel -> feste Liste. Verglichen wird der Wortstamm, gespeichert der lesbare Name

// Was in der App als Reiter steht. Nichts gewählt heißt alle, die Hauptliste ist immer dabei
export function visibleLists<T extends List>(all: T[], chosen: string[], main: string): T[] {
  if (!chosen.length) return all
  return [...new Set(chosen.includes(main) ? chosen : [main, ...chosen])].flatMap((id) => all.find((l) => l.listUuid === id) ?? [])
}

export const fixedList = (assign: Assign, itemId: string): string | undefined => Object.entries(assign).find(([name]) => nameKey(name) === nameKey(itemId))?.[1]
export const assignTo = (assign: Assign, itemId: string, listUuid: string | undefined): Assign => ({ ...Object.fromEntries(Object.entries(assign).filter(([name]) => nameKey(name) !== nameKey(itemId))), ...(listUuid && { [itemId]: listUuid }) })

// Steht ein Artikel für diese Gerichte schon auf einer Liste, bleibt er dort. Sonst stünde er nach einer Änderung auf zweien
export function bookedLists(needs: Pick<Need, 'itemId' | 'parts'>[], removed: string[], books: [string, SentRow[]][]): Map<string, string> {
  const out = new Map<string, string>()
  for (const need of needs) {
    const key = nameKey(need.itemId), sources = new Set([...removed, ...need.parts.map((p) => p.source)])
    const hit = books.find(([, rows]) => rows.some((r) => nameKey(r.itemId) === key && sources.has(r.source)))
    if (hit) out.set(key, hit[0])
  }
  return out
}

// known: Listen, die diese Person wirklich hat. wish: im Text ausdrücklich genannte Liste
export function splitByList<T extends { itemId: string }>(items: T[], target: string, assign: Assign, known: string[], booked = new Map<string, string>(), wish?: (item: T) => string | undefined): { listUuid: string; items: T[] }[] {
  const out = new Map<string, T[]>(), fixed = new Map(Object.entries(assign).map(([name, list]) => [nameKey(name), list]))
  for (const item of items) {
    const key = nameKey(item.itemId), list = [wish?.(item), booked.get(key), fixed.get(key)].find((id) => id && known.includes(id)) ?? target
    out.set(list, [...(out.get(list) ?? []), item])
  }
  return [...out].map(([listUuid, items]) => ({ listUuid, items }))
}

// ── Von Hand ändern ─────────────────────────────────────────────────────────
const place = (list: BringItem[], c: BringChange) => list.findIndex((i) => (c.uuid ? i.uuid === c.uuid : i.itemId === c.itemId))
export function applyChanges(list: BringItem[], changes: BringChange[]): BringItem[] {
  const out = [...list]
  for (const c of changes) {
    const at = place(out, c)
    if (c.operation !== 'TO_PURCHASE') { if (at >= 0) out.splice(at, 1) } else {
      const item = { itemId: c.itemId, specification: c.spec, ...(c.uuid && { uuid: c.uuid }) }
      if (at >= 0) out[at] = item; else out.push(item)
    }
  }
  return out
}
// Der Weg zurück, aus dem Stand davor
export function inverse(list: BringItem[], changes: BringChange[]): BringChange[] {
  const back: BringChange[] = []
  let now = list
  for (const c of changes) {
    const old = now[place(now, c)]
    if (old) back.unshift({ itemId: old.itemId, spec: old.specification, ...(old.uuid && { uuid: old.uuid }), operation: 'TO_PURCHASE' })
    else if (c.operation === 'TO_PURCHASE') back.unshift({ ...c, operation: 'REMOVE' })
    now = applyChanges(now, [c])
  }
  return back
}
export const tickOff = (i: BringItem): BringChange => ({ itemId: i.itemId, spec: i.specification, ...(i.uuid && { uuid: i.uuid }), operation: 'TO_RECENTLY' })

// Auf eine andere Liste. Steht der Artikel dort schon, bleibt der Text stehen und unserer kommt dahinter
export function moveItem(item: BringItem, spec: string, from: string, to: string, there: BringItem[], newId: () => string): ListPart[] {
  const same = there.find((i) => nameKey(i.itemId) === nameKey(item.itemId)), theirs = same?.specification.trim() ?? ''
  const joined = !theirs ? spec : !spec || theirs.includes(spec) ? theirs : `${theirs} + ${spec}`, fits = same && joined.length <= SPEC_MAX
  const add: BringChange[] = fits && joined === theirs ? [] : [{ itemId: item.itemId, spec: fits ? joined : spec, uuid: (fits && same.uuid) || newId(), operation: 'TO_PURCHASE' }]
  return [{ listUuid: from, changes: [{ ...tickOff(item), operation: 'REMOVE' }] }, { listUuid: to, changes: add }]
}
// Beim Verschieben ziehen unsere Vermerke mit um. Sonst landete die nächste Änderung am Plan wieder auf der alten Liste
export function moveBooks(parts: ListPart[], read: (listUuid: string) => Book): Map<string, Book> {
  const books = new Map(parts.map((p) => [p.listUuid, read(p.listUuid)]))
  for (const from of parts) for (const gone of from.changes.filter((c) => c.operation === 'REMOVE')) {
    const key = nameKey(gone.itemId), is = (x: { itemId: string }) => nameKey(x.itemId) === key
    const to = parts.find((p) => p !== from && (!p.changes.length || p.changes.some((c) => c.operation === 'TO_PURCHASE' && is(c))))
    if (!to) continue
    const a = books.get(from.listUuid)!, b = books.get(to.listUuid)!, spec = to.changes.find(is)?.spec
    books.set(from.listUuid, { rows: a.rows.filter((r) => !is(r)), written: a.written.filter((w) => !is(w)) })
    books.set(to.listUuid, { rows: [...b.rows, ...a.rows.filter(is)], written: [...b.written, ...a.written.filter((w) => is(w) && w.spec === spec)] })
  }
  return books
}
