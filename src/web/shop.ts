// Bindeglied zwischen Speicher und Kern: Bedarf berechnen und absenden.
import { useCallback } from 'react'
import { buildDemand, sourcesFromPlan, type Need } from '../core/demand.ts'
import { bookedLists, splitByList } from '../core/lists.ts'
import { fixedMarks, joinMarks } from '../core/marks.ts'
import { restock, type Bought, type ListBook } from '../core/pantry.ts'
import { reconcile } from '../core/reconcile.ts'
import type { Ingredient } from '../core/types.ts'
import { newId, store, today } from './store.ts'
import { reason, useToast } from './ui.tsx'

export function needsForRange(from: string, to: string): { needs: Need[]; removed: string[] } {
  const { plan, recipeMap, catalog } = store, sent = store.sentRows.flatMap(([, rows]) => rows)
  const planned = new Set(plan.filter((e) => e.date).map((e) => e.id))
  const removed = [...new Set(sent.map((r) => r.source))].filter((id) => id.length !== 0 && !id.startsWith('import:') && id !== 'vorrat' && !planned.has(id))
  return { needs: buildDemand({ sources: sourcesFromPlan(plan, recipeMap, from, to), catalog, sent, removed, ...athome() }), removed }
}
// Was schon da ist: Vorrat, Grundzutaten und beim Durchgehen Abgewähltes
const athome = () => { const { pantry, settings: s } = store, now = today(); return { pantry: s.pantry ? pantry : [], staples: s.staples, have: Object.fromEntries(Object.entries(s.have).filter(([, day]) => day >= now)) } }
// Ein Rezept, das nicht geplant ist
export const needsForRecipe = (dish: string, ingredients: Ingredient[]): Need[] => buildDemand({ sources: [{ id: `import:${newId()}`, dish, date: today(), ingredients }], catalog: store.catalog, ...athome() })

// Was nach dem Einkauf in den Vorrat könnte. Nur Listen, deren Stand da ist, sonst sähe alles gekauft aus
export const listBooks = (): ListBook[] => store.lists.flatMap((l) => { const open = store.items.get(l.listUuid), { written, sendId } = store.sent(l.listUuid); return open && store.current(l.listUuid) ? [{ written, open, sendId }] : [] })
export const justBought = (): Bought[] => (store.settings.pantry ? restock(listBooks(), store.pantry, store.settings.stored, store.catalog) : [])

// Bewusst Eingetipptes nie wegen Vorrat oder Grundzutat verstecken
export const needsForItems = (ingredients: Ingredient[]): Need[] => buildDemand({ sources: [{ id: `import:${newId()}`, ingredients }], catalog: store.catalog })
// So steht es nachher in Bring!: dieselbe Rechnung wie beim Senden
export const specOf = (n: Need, dishes = false) => reconcile({ needs: [{ ...n, checked: true }], purchase: [], showDishes: dishes }).changes[0]?.spec ?? ''

const listName = (id: string) => store.lists.find((l) => l.listUuid === id)?.name ?? 'Bring!'

interface More {
  removed?: string[]; target?: string
  wish?: (n: Need) => string | undefined // im Text ausdrücklich genannte Liste
  recount?: () => { needs: Need[]; removed: string[] } // hat gerade jemand anderes gesendet, wird damit neu gerechnet
}
// Verteilt auf die Listen, je Liste eine Übergabe. „Zurück“ nimmt alle zurück
export function useSend() {
  const toast = useToast()
  return useCallback(async (needs: Need[], more: More = {}): Promise<boolean> => {
    if (!needs.some((n) => n.checked)) return false
    const { account } = store.backend
    if (account && !account.bring) { try { location.assign(await account.official(needs.filter((n) => n.checked), 'Einkauf')); return true } catch (error) { toast({ text: reason(error), tone: 'bad' }); return false } }
    if (!store.lists.length) await store.loadLists()
    if (store.unlinked && (await store.askBring())) await store.loadLists()
    if (!store.lists.length) { toast({ text: store.trouble || 'In Bring! gibt es noch keine Liste.', tone: 'bad' }); return false }
    const sent: { seq: number; text: string }[] = [], failed: string[] = [], notes = new Set<string>(), { settings } = store
    let count = 0, whole = true
    const pass = async (all: Need[], removed: string[], again: boolean): Promise<void> => {
      const done = all.filter((n) => n.checked).map((n) => { const marks = joinMarks(n.marks, fixedMarks(settings.marks, n.itemId)); return { ...n, ...(marks.length && { marks }) } })
      const jobs = splitByList(done, more.target ?? store.main, settings.assign, store.lists.map((l) => l.listUuid), bookedLists(done, removed, store.sentRows), more.wish && ((n) => more.wish!(all.find((x) => x.itemId === n.itemId)!)))
      const retry = (await Promise.all(jobs.map(async ({ listUuid, items }) => {
        try {
          const { seq, note } = await store.linked(() => store.backend.send({ sendId: crypto.randomUUID(), listUuid, needs: items, removed, ledger: store.sent(listUuid).version, showDishes: settings.showDishes }))
          sent.push({ seq, text: `${items.length === 1 ? items[0]!.name : items.length} auf ${listName(listUuid)}` }); count += items.length
          if (note) notes.add(note)
          await store.loadList(listUuid)
          return []
        } catch (error) {
          if (again && (error as { kind?: string }).kind === 'stale') return items
          failed.push(jobs.length > 1 ? `${listName(listUuid)}: ${reason(error)}` : reason(error))
          return []
        }
      }))).flat()
      whole &&= jobs.length === 1
      if (!retry.length) return
      // Ein anderes Handy war schneller: Stand holen, neu rechnen, einmal von selbst wiederholen
      await store.backend.sync?.()
      const fresh = more.recount?.(), keys = new Set(retry.map((n) => n.itemId))
      await pass(fresh ? fresh.needs.filter((n) => keys.has(n.itemId)) : retry, fresh?.removed ?? removed, false)
    }
    await pass(needs, more.removed ?? [], true)
    const text = [sent.length === 1 && whole && count > 1 ? `${count} an Bring! gesendet` : sent.map((s) => s.text).join(', ') || (failed.length ? '' : 'Steht schon alles auf der Liste'), ...failed, ...notes].filter(Boolean).join('. ')
    toast({ text, ...((failed.length || notes.size) && { tone: 'bad' as const }), ...(sent.length && { undo: () => store.undo(...sent.map((s) => s.seq)) }) })
    return !failed.length
  }, [toast])
}
