// Bindeglied zwischen Speicher und Kern: Bedarf berechnen und absenden.
import { useCallback } from 'react'
import { buildDemand, sourcesFromPlan, type Need, type NeedSource } from '../core/demand.ts'
import { bookedLists, splitByList } from '../core/lists.ts'
import { reconcile } from '../core/reconcile.ts'
import type { Ingredient } from '../core/types.ts'
import { newId, store } from './store.ts'
import { reason, useToast } from './ui.tsx'

export function needsForRange(from: string, to: string): { needs: Need[]; removed: string[] } {
  const { plan, recipeMap, catalog, pantry, settings } = store, sent = store.sentRows.flatMap(([, rows]) => rows)
  const planned = new Set(plan.filter((e) => e.date).map((e) => e.id))
  const removed = [...new Set(sent.map((r) => r.source))].filter((id) => id.length !== 0 && !id.startsWith('import:') && id !== 'vorrat' && !planned.has(id))
  return { needs: buildDemand({ sources: sourcesFromPlan(plan, recipeMap, from, to), catalog, pantry: settings.pantry ? pantry : [], staples: settings.staples, sent, removed }), removed }
}

export const needsForItems = (ingredients: Ingredient[], id = `import:${newId()}`, dish?: string): Need[] => {
  const sources: NeedSource[] = [{ id, ...(dish && { dish }), ingredients }]
  // Bewusst Eingetipptes nie wegen Vorrat oder Grundzutat verstecken
  return buildDemand({ sources, catalog: store.catalog })
}
// So steht es nachher in Bring!: dieselbe Rechnung wie beim Senden
export const specOf = (n: Need, dishes = false) => reconcile({ needs: [{ ...n, checked: true }], purchase: [], showDishes: dishes }).changes[0]?.spec ?? ''

const listName = (id: string) => store.lists.find((l) => l.listUuid === id)?.name ?? 'Bring!'

// Verteilt auf die Listen, je Liste eine Übergabe. „Zurück“ nimmt alle zurück
export function useSend() {
  const toast = useToast()
  return useCallback(async (needs: Need[], removed: string[] = [], target = store.main, wish?: (n: Need) => string | undefined): Promise<boolean> => {
    const done = needs.filter((n) => n.checked)
    if (!done.length) return false
    if (!store.lists.length) await store.loadLists()
    if (!store.lists.length) { toast({ text: store.trouble || 'In Bring! gibt es noch keine Liste.', tone: 'bad' }); return false }
    const jobs = splitByList(done, target, store.settings.assign, store.lists.map((l) => l.listUuid), bookedLists(done, removed, store.sentRows), wish)
    const sent: { seq: number; text: string }[] = [], failed: string[] = []
    await Promise.all(jobs.map(async ({ listUuid, items }) => {
      const text = `${items.length === 1 ? items[0]!.name : items.length} auf ${listName(listUuid)}`
      try { sent.push({ text, seq: await store.backend.send({ sendId: crypto.randomUUID(), listUuid, needs: items, removed, ledger: store.sent(listUuid).version, showDishes: store.settings.showDishes }) }); await store.loadList(listUuid) }
      catch (error) { failed.push(jobs.length > 1 ? `${listName(listUuid)}: ${reason(error)}` : reason(error)) }
    }))
    const text = [sent.length === 1 && jobs.length === 1 && done.length > 1 ? `${done.length} an Bring! gesendet` : sent.map((s) => s.text).join(', '), ...failed].filter(Boolean).join('. ')
    toast({ text, ...(failed.length && { tone: 'bad' as const }), ...(sent.length && { undo: () => store.undo(...sent.map((s) => s.seq)) }) })
    return !failed.length
  }, [toast])
}
