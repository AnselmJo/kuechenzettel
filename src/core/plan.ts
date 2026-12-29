// Vom getippten oder eingefügten Gericht zum Eintrag in der Woche.
// Ein Name genügt. Ein Rezept entsteht nur, wenn ein Link oder Zutaten dabei sind.
import { guessCourse, type Course } from './course.ts'
import { isCookidoo, mondayOf, normalizeUrl, toIngredient, addDays } from './import.ts'
import type { Change } from './sync.ts'
import type { ParsedItem, PlanEntry, Recipe } from './types.ts'

export type Stored = Recipe & { id: string }
export interface NewDish { title: string; url?: string; course?: Course; recipeId?: string; recipe?: Recipe }
export interface PlanContext { recipes: Stored[]; servings: number; by: string; newId: () => string }
type Records = Change['records']

export const linkTitle = (url: string) => (isCookidoo(url) ? 'Cookidoo-Rezept' : new URL(url).hostname.replace(/^www\./, ''))

// Nur Felder, die der Server kennt (model.ts), ohne Leeres
export function recipeRecord({ id: _id, ...r }: Recipe, id: string, by: string): Records[number] {
  const patch = { ...r, title: r.title.slice(0, 200), ingredients: r.ingredients.map((i) => toIngredient(i as ParsedItem)), by }
  return { type: 'recipe', id, patch: JSON.parse(JSON.stringify(patch)) as Record<string, unknown> }
}

// Erst über den Link, dann über den Namen. Gleicher Name mit anderem Link ist ein anderes Rezept
export function knownRecipe(dish: NewDish, recipes: Stored[]): Stored | undefined {
  const url = dish.url && normalizeUrl(dish.url), title = dish.title.trim().toLowerCase()
  return recipes.find((r) => r.id === dish.recipeId) ?? (url ? recipes.find((r) => r.url && normalizeUrl(r.url) === url) : undefined) ?? recipes.find((r) => title && r.title.toLowerCase() === title && (!url || !r.url))
}

// date null = Idee. taken: Gänge, die es an dem Tag schon gibt
export function planDish(dish: NewDish, date: string | null, taken: (Course | undefined)[], { recipes, servings, by, newId }: PlanContext): { title: string; records: Records } {
  const known = knownRecipe(dish, recipes), url = dish.url && normalizeUrl(dish.url)
  const title = (dish.title || known?.title || (url ? linkTitle(url) : '')).slice(0, 120)
  const fresh: Recipe | undefined = known ? undefined : dish.recipe ? { ...dish.recipe, ...(url && { url }) } : url ? { title, source: isCookidoo(url) ? 'cookidoo' : 'web', url, ingredients: [] } : undefined
  const recipeId = known?.id ?? (fresh && newId())
  const course = dish.course ?? known?.course ?? fresh?.course ?? (date ? guessCourse(title, known?.tags, taken) : undefined)
  return { title, records: [
    ...(fresh ? [recipeRecord(fresh, recipeId!, by)] : known && url && !known.url ? [{ type: 'recipe', id: known.id, patch: { url } }] : []),
    { type: 'plan', id: newId(), patch: { title, date, ...(course && { course }), ...(recipeId && { recipeId, servings }), by } },
  ] }
}

export const weekDays = (today: string, page: number, start: 'heute' | 'montag' | string): string[] => {
  const first = addDays(start === 'montag' ? mondayOf(today) : today, page * 7)
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}
// Wohin der Cursor nach der Eingabetaste springt
export const nextFree = (days: string[], after: string, plan: PlanEntry[], today: string): string | undefined => {
  const taken = new Set(plan.map((e) => e.date))
  return days.find((d) => d > after && d >= today && !taken.has(d))
}

// Verschieben: Auf einem belegten Tag tauschen die Gerichte mit demselben Gang den Platz. Der Gang bleibt
export function moveDishes(ids: string[], date: string, plan: PlanEntry[]): Records {
  const mine = plan.filter((e) => ids.includes(e.id)), from = mine[0]?.date ?? null
  if (!mine.length || from === date) return []
  const back = plan.filter((e) => e.date === date && mine.some((m) => (m.course ?? 'main') === (e.course ?? 'main')))
  return [...mine.map((e) => ({ type: 'plan', id: e.id, patch: { date } })), ...back.map((e) => ({ type: 'plan', id: e.id, patch: { date: from } }))]
}
