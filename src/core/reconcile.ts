// Abgleich mit der echten Bring!-Liste: möglichst wenige, sichere Änderungen.
// Grundsatz: Was andere geschrieben haben, wird nie überschrieben. Gleiche Mengen werden zusammengezählt: 1 und 1 ergibt 2.
import type { Amount, BringChange, BringItem } from './types.ts'
import type { Need } from './demand.ts'
import { joinMarks } from './marks.ts'
import { nameKey } from './names.ts'
import { sumAmounts } from './units.ts'
import { addTo, buildSpec, SPEC_LIMIT, SPEC_MAX } from './spec.ts'

// Was wir zuletzt auf diese Liste geschrieben haben und dort noch offen ist
export interface Written {
  itemId: string
  spec: string
  parts: { variant: string; amounts: Amount[] }[]
  notes: string[]
  dishes: string[]
}

export interface ReconcileInput {
  needs: Need[]
  purchase: BringItem[] // aktueller Stand der Liste
  written?: Written[]
  showDishes?: boolean
  limit?: number
  newId?: () => string
}

export interface ReconcileResult {
  changes: BringChange[]
  undo: BringChange[]
  written: Written[]
  added: number
  updated: number
  removed: number
  untouched: number
}

type Parts = Written['parts']

function mergeParts(a: Parts, b: Parts): Parts {
  const variants = [...new Set([...a, ...b].map((p) => p.variant))]
  return variants.map((variant) => ({ variant, amounts: sumAmounts([...a, ...b].filter((p) => p.variant === variant).flatMap((p) => p.amounts)).filter((x) => x.value > 1e-6) }))
}

const specOf = (parts: Parts, notes: string[], dishes: string[], limit: number) =>
  buildSpec(parts.flatMap((p) => (p.amounts.length ? p.amounts.map((amount) => ({ amount, variant: p.variant })) : p.variant ? [{ variant: p.variant }] : [])), notes, dishes, limit)

// Was wirklich auf die Liste soll. Wer Abgewähltes wieder anhakt, meint den vollen Bedarf.
function wanted(need: Need): Parts {
  if (need.delta.length) return need.delta
  if (need.total.length) return need.total
  return mergeParts(need.parts.map(({ variant, amounts }) => ({ variant, amounts })), [])
}

export function reconcile({ needs, purchase, written = [], showDishes = true, limit = SPEC_LIMIT, newId = () => crypto.randomUUID() }: ReconcileInput): ReconcileResult {
  const out: ReconcileResult = { changes: [], undo: [], written: [], added: 0, updated: 0, removed: 0, untouched: 0 }
  // Bring! erlaubt mehrere Kacheln mit demselben Artikel. Steht unsere dabei, zählt die, sonst die erste
  const noted = new Map(written.map((w) => [nameKey(w.itemId), w.spec])), onList = new Map<string, BringItem>()
  for (const item of purchase) { const key = nameKey(item.itemId); if (!onList.has(key) || (item.specification === noted.get(key) && onList.get(key)!.specification !== item.specification)) onList.set(key, item) }
  // Vermerke für Artikel, die abgehakt oder gelöscht wurden, sind erledigt
  const book = new Map(written.filter((w) => onList.get(nameKey(w.itemId))?.specification === w.spec).map((w) => [nameKey(w.itemId), w]))

  for (const need of needs.filter((n) => n.checked)) {
    const key = nameKey(need.itemId)
    const existing = onList.get(key)
    const mine = book.get(key)
    const add = wanted(need)
    const dishes = showDishes ? need.dishes : []

    const create = () => {
      const parts = mergeParts(add, [])
      if (add.some((p) => p.amounts.length) && !parts.some((p) => p.amounts.length)) return // nur weniger, aber schon gekauft
      const spec = specOf(parts, need.notes, dishes, limit)
      const uuid = newId()
      out.changes.push({ itemId: need.itemId, spec, uuid, operation: 'TO_PURCHASE' })
      out.undo.push({ itemId: need.itemId, spec, uuid, operation: 'REMOVE' })
      book.set(key, { itemId: need.itemId, spec, parts, notes: need.notes, dishes })
      if (need.marks?.length) out.changes.push({ itemId: need.itemId, spec: '', uuid, operation: 'ATTRIBUTE_UPDATE', marks: need.marks })
      out.added++
    }
    if (!existing) { create(); continue }
    // Vorhandene Markierungen bleiben, neue kommen dazu
    const before = existing.marks ?? [], marks = joinMarks(before, need.marks)
    if (existing.uuid && need.state !== 'less' && marks.length > before.length) {
      const mark = { itemId: existing.itemId, spec: '', uuid: existing.uuid, operation: 'ATTRIBUTE_UPDATE' as const }
      out.changes.push({ ...mark, marks }); out.undo.push({ ...mark, marks: before })
    }

    const back: BringChange = { itemId: existing.itemId, spec: existing.specification, ...(existing.uuid && { uuid: existing.uuid }), operation: 'TO_PURCHASE' }
    if (mine) {
      const parts = mergeParts(mine.parts, add)
      const nothingLeft = need.state === 'less' && !parts.some((p) => p.amounts.length)
      if (nothingLeft) {
        out.changes.push({ ...back, operation: 'REMOVE' })
        out.undo.push(back)
        book.delete(key)
        out.removed++
        continue
      }
      const notes = [...new Set([...mine.notes, ...need.notes])]
      const names = need.state === 'less' ? dishes : [...new Set([...mine.dishes, ...dishes])]
      const spec = specOf(parts, notes, names, limit)
      if (spec === existing.specification) { out.untouched++; continue }
      out.changes.push({ ...back, spec })
      out.undo.push(back)
      book.set(key, { itemId: need.itemId, spec, parts, notes, dishes: names })
      out.updated++
      continue
    }

    // Eintrag von jemand anderem: Text bleibt vorne stehen, unserer kommt dahinter
    if (need.state === 'less') { out.untouched++; continue }
    const parts = mergeParts(add, []), theirs = existing.specification.trim()
    // Reine Mengen werden dazugezählt, der Rest kommt dahinter
    const sum = addTo(theirs, theirs && !need.notes.length ? parts.filter((p) => !p.variant).flatMap((p) => p.amounts) : []), counted = sum.spec !== theirs
    const ours = specOf(counted ? parts.map((p) => (p.variant ? p : { ...p, amounts: sum.rest })) : parts, need.notes, [], limit)
    const spec = !theirs ? specOf(parts, need.notes, dishes, limit) : !ours || (!counted && theirs.includes(ours) && !parts.some((p) => p.amounts.length)) ? sum.spec : `${sum.spec} + ${ours}`
    if (spec === theirs) { out.untouched++; continue }
    if (spec.length > SPEC_MAX) { create(); continue } // passt nicht mehr dahinter: eigene Kachel, damit keine Menge verloren geht
    out.changes.push({ ...back, spec })
    out.undo.push(back)
    out.updated++
  }
  out.undo.reverse()
  out.written = [...book.values()]
  return out
}
