// Bindeglied zwischen Speicher und Kern: Bedarf berechnen und absenden.
import { useCallback } from 'react'
import { buildDemand, sourcesFromPlan, type Need, type NeedSource } from '../core/demand.ts'
import { addDays } from '../core/import.ts'
import { reconcile } from '../core/reconcile.ts'
import type { Ingredient } from '../core/types.ts'
import { newId, store, today } from './store.ts'
import { useToast } from './alt.tsx'

export function needsForRange(from: string, to: string): { needs: Need[]; removed: string[] } {
  const { plan, recipeMap, catalog, pantry, settings } = store
  const { rows } = store.sent(settings.main)
  const planned = new Set(plan.filter((e) => e.date).map((e) => e.id))
  const removed = [...new Set(rows.map((r) => r.source))].filter((id) => id.length !== 0 && !id.startsWith('import:') && id !== 'vorrat' && !planned.has(id))
  return { needs: buildDemand({ sources: sourcesFromPlan(plan, recipeMap, from, to), catalog, pantry, staples: settings.staples, sent: rows, removed }), removed }
}
export const nextDays = (count = 7) => needsForRange(today(), addDays(today(), count - 1))

export const needsForItems = (ingredients: Ingredient[], id = `import:${newId()}`, dish?: string): Need[] => {
  const sources: NeedSource[] = [{ id, ...(dish && { dish }), ingredients }]
  // Bewusst Eingetipptes nie wegen Vorrat oder Grundzutat verstecken
  return buildDemand({ sources, catalog: store.catalog })
}
// So steht es nachher in Bring!: dieselbe Rechnung wie beim Senden
export const specOf = (n: Need, dishes = false) => reconcile({ needs: [{ ...n, checked: true }], purchase: [], showDishes: dishes }).changes[0]?.spec ?? ''

export function useSend() {
  const toast = useToast()
  return useCallback(async (needs: Need[], removed: string[] = [], listUuid = store.settings.main): Promise<boolean> => {
    const done = needs.filter((n) => n.checked)
    if (!done.length) return false
    const sendId = crypto.randomUUID()
    try {
      await store.backend.send({ sendId, listUuid, needs, removed, ledger: store.sent(listUuid).version, showDishes: store.settings.showDishes })
      const seq = store.history[0]?.seq ?? 0
      toast({ items: done.map((n) => n.name), undo: () => store.undo(seq) })
      return true
    } catch (error) { toast({ text: (error as Error).message, icon: 'x', tone: 'bad' }); return false }
  }, [toast])
}
