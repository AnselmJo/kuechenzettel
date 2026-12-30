// Vom getippten oder eingefügten Gericht zum Eintrag in der Woche.
// Ein Name genügt. Ein Rezept entsteht nur, wenn ein Link oder Zutaten dabei sind.
import { guessCourse, type Course } from './course.ts'
import { nameIn } from './dishes.ts'
import { isCookidoo, mondayOf, normalizeUrl, toIngredient, addDays } from './import.ts'
import { problemWith } from './model.ts'
import type { Change } from './sync.ts'
import type { ParsedItem, PlanEntry, Recipe } from './types.ts'

export type Stored = Recipe & { id: string }
export interface NewDish { title: string; url?: string; course?: Course; recipeId?: string; recipe?: Recipe }
export interface PlanContext { recipes: Stored[]; servings: number; by: string; newId: () => string }
type Records = Change['records']

export const linkTitle = (url: string) => (isCookidoo(url) ? 'Cookidoo-Rezept' : (URL.canParse(url) && new URL(url).hostname.replace(/^www\./, '')) || 'Rezept')

// Nur Felder, die der Server kennt (model.ts), ohne Leeres
const recipePatch = (r: Omit<Recipe, 'id' | 'title' | 'source'>) => JSON.parse(JSON.stringify({ ...r, ingredients: r.ingredients.map((i) => toIngredient(i as ParsedItem)) })) as Record<string, unknown>
export const recipeRecord = ({ id: _id, title, source, ...r }: Recipe, id: string, by: string): Records[number] => ({ type: 'recipe', id, patch: { title: title.slice(0, 200), source, ...recipePatch(r), by } })

// Erst über den Link, dann über den Namen. Gleicher Name mit anderem Link ist ein anderes Rezept
export function knownRecipe(dish: NewDish, recipes: Stored[]): Stored | undefined {
  const url = dish.url && normalizeUrl(dish.url), title = dish.title.trim().toLowerCase()
  return recipes.find((r) => r.id === dish.recipeId) ?? (url ? recipes.find((r) => r.url && normalizeUrl(r.url) === url) : undefined) ?? recipes.find((r) => title && r.title.toLowerCase() === title && (!url || !r.url))
}

// Das Rezept zum Gericht: ein bekanntes, ein neues oder keins. Fehlendes wird ergänzt, Vorhandenes nie überschrieben
function recipeFor(dish: NewDish, { recipes, by, newId }: PlanContext, always = false): { title: string; id?: string; recipe?: Recipe | undefined; records: Records } {
  const url = dish.url && normalizeUrl(dish.url), found = knownRecipe(dish, recipes)
  const known = always && dish.recipe?.ingredients.length && found?.ingredients?.length ? undefined : found // In den Rezepten steht ein zweites mit Zutaten daneben
  const title = (dish.title || known?.title || (url ? linkTitle(url) : '')).slice(0, 120)
  if (known) {
    const patch: Record<string, unknown> = { ...(url && !known.url && { url }) }
    if (dish.recipe?.ingredients.length && !known.ingredients?.length) { const { title: _title, source: _source, url: _url, ...rest } = dish.recipe; Object.assign(patch, recipePatch(rest)) }
    return { title, id: known.id, recipe: known, records: Object.keys(patch).length ? [{ type: 'recipe', id: known.id, patch }] : [] }
  }
  if (!url && !dish.recipe && !always) return { title, records: [] }
  const recipe: Recipe = { title, source: isCookidoo(url) ? 'cookidoo' : url ? 'web' : 'own', ...(dish.course && { course: dish.course }), ...dish.recipe, ...(url && { url }), ingredients: dish.recipe?.ingredients ?? [] }, id = newId()
  return { title, id, recipe, records: [recipeRecord(recipe, id, by)] }
}

// Noch kein richtiger Name: der Platzhalter oder der Satz, den eine App beim Teilen davorsetzt
export const needsName = ({ title, url }: Pick<Recipe, 'title' | 'url'>) => Boolean(url && (title === linkTitle(url) || nameIn(title, url) !== title))
// Was eine Seite über das Rezept verrät. Ergänzt nur, was fehlt, eigene Namen bleiben
export function linkPatch(known: Stored, page: Recipe, plan: PlanEntry[]): Records {
  const patch: Record<string, unknown> = {}, title = page.title.slice(0, 120), sentence = known.title.endsWith(title) && /[:：]\s*$/.test(known.title.slice(0, -title.length)), rename = Boolean(known.url && title && title !== known.title && (sentence || needsName(known)))
  const { title: _title, source: _source, url: _url, id: _id, ingredients, ...rest } = page
  if (rename) patch.title = title
  if (!known.ingredients.length && ingredients.length) patch.ingredients = recipePatch({ ingredients }).ingredients
  for (const [key, v] of Object.entries(rest)) if (known[key as keyof Recipe] === undefined && v !== undefined) patch[key] = v
  for (const [key, v] of Object.entries(patch)) if (problemWith([{ type: 'recipe', id: known.id, patch: { [key]: v } }])) delete patch[key] // fremde Seiten liefern auch Unfug: dann fehlt nur dieses Feld
  if (!Object.keys(patch).length) return []
  return [{ type: 'recipe', id: known.id, patch }, ...(rename ? plan.filter((e) => e.recipeId === known.id && e.title === known.title).map((e) => ({ type: 'plan', id: e.id, patch: { title } })) : [])]
}

// date null = Idee. taken: Gänge, die es an dem Tag schon gibt
export function planDish(dish: NewDish, date: string | null, taken: (Course | undefined)[], context: PlanContext): { title: string; records: Records } {
  const { title, id, recipe, records } = recipeFor(dish, context), course = dish.course ?? recipe?.course ?? (date ? guessCourse(title, recipe?.tags, taken) : undefined)
  return { title, records: [...records, { type: 'plan', id: context.newId(), patch: { title, date, ...(course && { course }), ...(id && { recipeId: id, servings: context.servings }), by: context.by } }] }
}

// Mehrere auf einmal, aus dem Einfügen. Ohne Tag werden es Ideen
export function addDishes(dishes: (NewDish & { date?: string })[], to: 'week' | 'recipes', plan: PlanEntry[], context: PlanContext): Records {
  const recipes = [...context.recipes], days = plan.map(({ date, course }) => ({ date, course }))
  return dishes.flatMap((dish) => {
    const date = dish.date ?? null, now = { ...context, recipes }
    const { records } = to === 'recipes' ? recipeFor(dish, now, true) : planDish(dish, date, days.filter((d) => date && d.date === date).map((d) => d.course), now)
    for (const { type, id, patch } of records) {
      if (type === 'plan') { days.push({ date, course: patch!.course as Course | undefined }); continue }
      const at = recipes.findIndex((r) => r.id === id), next = { ...recipes[at], ...patch, id } as Stored
      if (at < 0) recipes.push(next); else recipes[at] = next
    }
    return records
  })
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

// Für Geteiltes aus anderen Apps: der nächste Tag ab heute, an dem noch nichts steht
export const freeDay = (plan: PlanEntry[], today: string): string => Array.from({ length: 60 }, (_, i) => addDays(today, i)).find((d) => !plan.some((e) => e.date === d)) ?? today

// Verschieben: Auf einem belegten Tag tauschen die Gerichte mit demselben Gang den Platz. Der Gang bleibt
export function moveDishes(ids: string[], date: string, plan: PlanEntry[]): Records {
  const mine = plan.filter((e) => ids.includes(e.id)), from = mine[0]?.date ?? null
  if (!mine.length || from === date) return []
  const back = plan.filter((e) => e.date === date && mine.some((m) => (m.course ?? 'main') === (e.course ?? 'main')))
  return [...mine.map((e) => ({ type: 'plan', id: e.id, patch: { date } })), ...back.map((e) => ({ type: 'plan', id: e.id, patch: { date: from } }))]
}
