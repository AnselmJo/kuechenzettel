// Leere Tage füllen: erst die Ideen-Ablage, dann lange nicht Gekochtes. Bewusst ohne Zufall, damit es erklärbar bleibt.
import type { PlanEntry, Recipe } from './types.ts'

export interface Suggestion { date: string; title: string; recipeId?: string; ideaId?: string }

export function fillEmptyDays(days: string[], plan: PlanEntry[], recipes: (Recipe & { id: string })[]): Suggestion[] {
  const taken = new Set(plan.filter((e) => e.date).map((e) => e.date))
  const empty = days.filter((d) => !taken.has(d))
  const ideas = plan.filter((e) => !e.date)
  const inUse = new Set(plan.map((e) => e.recipeId).filter(Boolean))
  const rest = recipes.filter((r) => !r.blocked && !inUse.has(r.id)).sort((a, b) => (a.lastCooked ?? '').localeCompare(b.lastCooked ?? '') || (b.rating ?? 0) - (a.rating ?? 0))
  const pool: Omit<Suggestion, 'date'>[] = [
    ...ideas.map((e) => ({ title: e.title, ideaId: e.id, ...(e.recipeId && { recipeId: e.recipeId }) })),
    ...rest.map((r) => ({ title: r.title, recipeId: r.id })),
  ]
  return empty.slice(0, pool.length).map((date, i) => ({ date, ...pool[i]! }))
}
