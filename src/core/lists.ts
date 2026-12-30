// Mehrere Einkaufslisten: Artikel mit fester Liste gehen dorthin, alles andere auf die gewählte.
import type { Need, SentRow } from './demand.ts'
import { joinMarks } from './marks.ts'
import { nameKey } from './names.ts'
import type { Written } from './reconcile.ts'
import { SPEC_MAX } from './spec.ts'
import type { BringChange, BringItem } from './types.ts'

export interface List { listUuid: string; name: string }
export interface ListPart { listUuid: string; changes: BringChange[] }
export interface Book { rows: SentRow[]; written: Written[] } // was wir auf eine Liste gebracht haben
type Assign = Record<string, string> // Artikel -> feste Liste. Verglichen wird der Wortstamm, gespeichert der lesbare Name

// Was in der App als Reiter steht: alle außer den ausgeblendeten. Neue Listen kommen von selbst hinten dazu, die Hauptliste ist immer dabei
export function visibleLists<T extends List>(all: T[], order: string[], hidden: string[], main: string): T[] {
  const place = (l: T) => { const at = order.indexOf(l.listUuid); return at < 0 ? order.length : at }
  return all.filter((l) => l.listUuid === main || !hidden.includes(l.listUuid)).sort((a, b) => place(a) - place(b))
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
    if (c.operation === 'ATTRIBUTE_UPDATE') { if (at >= 0) { const { marks: _old, ...item } = out[at]!; out[at] = { ...item, ...(c.marks?.length && { marks: c.marks }) } } } else if (c.operation !== 'TO_PURCHASE') { if (at >= 0) out.splice(at, 1) } else {
      const marks = out[at]?.marks, item: BringItem = { itemId: c.itemId, specification: c.spec, ...(c.uuid && { uuid: c.uuid }), ...(marks && { marks }) }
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
    const old = now[place(now, c)], mark = (i: BringItem): BringChange => ({ itemId: i.itemId, spec: '', ...(i.uuid && { uuid: i.uuid }), operation: 'ATTRIBUTE_UPDATE', marks: i.marks ?? [] })
    if (old && c.operation === 'ATTRIBUTE_UPDATE') back.unshift(mark(old))
    else if (old) back.unshift({ itemId: old.itemId, spec: old.specification, ...(old.uuid && { uuid: old.uuid }), operation: 'TO_PURCHASE' }, ...(old.marks?.length && c.operation !== 'TO_PURCHASE' ? [mark(old)] : []))
    else if (c.operation === 'TO_PURCHASE') back.unshift({ ...c, operation: 'REMOVE' })
    now = applyChanges(now, [c])
  }
  return back
}
export const tickOff = (i: BringItem): BringChange => ({ itemId: i.itemId, spec: i.specification, ...(i.uuid && { uuid: i.uuid }), operation: 'TO_RECENTLY' })

// Auf eine andere Liste oder unter einen anderen Namen, auch beides. Steht der Artikel dort schon, bleibt der Text stehen und unserer kommt dahinter
export function moveItem(item: BringItem, spec: string, from: string, to: string, there: BringItem[], newId: () => string, itemId = item.itemId): ListPart[] {
  const self = (i: BringItem) => from === to && i.itemId === item.itemId && i.uuid === item.uuid, same = there.find((i) => nameKey(i.itemId) === nameKey(itemId) && !self(i)), theirs = same?.specification.trim() ?? ''
  const joined = !theirs ? spec : !spec || theirs.includes(spec) ? theirs : `${theirs} + ${spec}`, fits = same && joined.length <= SPEC_MAX
  const uuid = (fits && same.uuid) || newId(), marks = joinMarks(fits ? same.marks : [], item.marks)
  const add: BringChange[] = [...(fits && joined === theirs ? [] : [{ itemId, spec: fits ? joined : spec, uuid, operation: 'TO_PURCHASE' as const, ...(itemId !== item.itemId && { was: item.itemId }) }]), ...(marks.length ? [{ itemId, spec: '', uuid, operation: 'ATTRIBUTE_UPDATE' as const, marks }] : [])]
  return [{ listUuid: from, changes: [{ ...tickOff(item), operation: 'REMOVE' }] }, { listUuid: to, changes: add }]
}
// Gegen den frischen Stand prüfen, bevor etwas rausgeht. gone: Artikel, die inzwischen jemand abgehakt hat. Sonst käme er durch Ändern oder Verschieben wieder
export function planChange(parts: ListPart[], read: (listUuid: string) => BringItem[], trusted = false): { parts: ListPart[]; back: ListPart[]; gone: string[] } {
  const gone: string[] = [], key = (c: BringChange) => nameKey(c.was ?? c.itemId), leaves = (c: BringChange) => c.operation === 'REMOVE' || c.operation === 'TO_RECENTLY'
  const comes = (c: BringChange, but: ListPart) => parts.some((p) => p !== but && p.changes.some((x) => x.operation === 'TO_PURCHASE' && key(x) === key(c)))
  const moved = (c: BringChange, but: ListPart) => parts.some((p) => p !== but && p.changes.some((x) => x.operation === 'REMOVE' && key(x) === key(c)))
  const out = parts.map((part) => {
    let now = read(part.listUuid)
    const changes = part.changes.filter((c) => {
      const there = place(now, c) >= 0
      if (!there && !trusted && (leaves(c) ? comes(c, part) : c.operation === 'TO_PURCHASE' && !moved(c, part))) gone.push(c.itemId)
      if (!there && c.operation !== 'TO_PURCHASE') return false
      now = applyChanges(now, [c])
      return true
    })
    return { listUuid: part.listUuid, changes }
  })
  const work = out.filter((p) => p.changes.length).sort((a, b) => Number(a.changes.some(leaves)) - Number(b.changes.some(leaves))) // erst dazu, dann weg: so geht nie etwas verloren
  return { parts: work, back: work.map(({ listUuid, changes }) => ({ listUuid, changes: inverse(read(listUuid), changes) })), gone }
}
// Beim Verschieben ziehen unsere Vermerke mit um. Sonst landete die nächste Änderung am Plan wieder auf der alten Liste
export function moveBooks(parts: ListPart[], read: (listUuid: string) => Book): Map<string, Book> {
  const books = new Map(parts.map((p) => [p.listUuid, read(p.listUuid)]))
  for (const from of parts) for (const gone of from.changes.filter((c) => c.operation === 'REMOVE')) {
    const key = nameKey(gone.itemId), is = (x: { itemId: string }) => nameKey(x.itemId) === key
    const to = parts.find((p) => p.listUuid !== from.listUuid && (p.changes.every((c) => c.operation === 'ATTRIBUTE_UPDATE') || p.changes.some((c) => c.operation === 'TO_PURCHASE' && is(c))))
    if (!to) continue
    const a = books.get(from.listUuid)!, b = books.get(to.listUuid)!, spec = to.changes.find(is)?.spec
    books.set(from.listUuid, { rows: a.rows.filter((r) => !is(r)), written: a.written.filter((w) => !is(w)) })
    books.set(to.listUuid, { rows: [...b.rows, ...a.rows.filter(is)], written: [...b.written, ...a.written.filter((w) => is(w) && w.spec === spec)] })
  }
  return books
}
