// Ein Rezept als Text zum Ändern, und wieder zurück. Heraus kommt nur, was sich wirklich geändert hat.
import { normalizeUrl, parseLine, parseMinutes, splitItems, toIngredient, unnumbered } from './import.ts'
import { isWebLink } from './model.ts'
import type { Ingredient, Recipe } from './types.ts'
import { formatAmount } from './units.ts'

export interface RecipeForm { servings: number; ingredients: string; steps: string; minutes: string; difficulty: string; tags: string; url: string }

// So, wie man es selbst schreiben würde: 2 Zwiebeln, gewürfelt
export const readable = (i: Ingredient) => [[i.amount && formatAmount(i.amount), i.name].filter(Boolean).join(' '), i.note, i.prep].filter(Boolean).join(', ')

export const toForm = (r: Recipe, servings: number): RecipeForm => ({
  servings: r.servings ?? servings, ingredients: r.ingredients.map(readable).join('\n'), steps: r.steps?.join('\n') ?? '', minutes: r.minutes ? String(r.minutes) : '', difficulty: r.difficulty ?? '', tags: r.tags?.join(', ') ?? '', url: r.url ?? '',
})

const lines = (text: string) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
// Je Zeile eine Zutat, nach dem Komma steht der Zusatz. Nur „Salz und Pfeffer“ sind zwei.
// Unveränderte Zeilen behalten alles, was im Text nicht steht, zum Beispiel „Grundzutat“
export function readIngredients(text: string, before: Ingredient[]): Ingredient[] {
  const known = new Map(before.map((i) => [readable(i), i]))
  return lines(text).map((l) => l.slice(0, 1000)).filter((l) => !/^#|^[^\d|,;]{2,40}:$/.test(l)).flatMap((l) => { const same = known.get(l); return same ? [same] : (l.includes(',') ? [l] : splitItems(l)).flatMap((x) => { const got = parseLine(x); return got ? [toIngredient(got)] : [] }) }).slice(0, 150)
}

export function editPatch(r: Recipe, before: RecipeForm, after: RecipeForm): Record<string, unknown> {
  const patch: Record<string, unknown> = {}, changed = (key: keyof RecipeForm) => String(before[key]).trim() !== String(after[key]).trim()
  if (changed('servings')) patch.servings = after.servings
  if (changed('ingredients')) patch.ingredients = readIngredients(after.ingredients, r.ingredients)
  if (changed('steps')) { const same = new Set(r.steps), steps = lines(after.steps).map((s) => (same.has(s) ? s : unnumbered(s)).slice(0, 3000)).filter(Boolean).slice(0, 100); patch.steps = steps.length ? steps : null }
  if (changed('minutes')) { const n = /^\d+$/.test(after.minutes.trim()) ? Number(after.minutes) : parseMinutes(after.minutes); if (n && n <= 6000) patch.minutes = n; else if (!after.minutes.trim()) patch.minutes = null }
  if (changed('difficulty')) patch.difficulty = after.difficulty || null
  if (changed('tags')) { const tags = [...new Set(after.tags.split(/[,;#\n]/).map((t) => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 20); patch.tags = tags.length ? tags : null }
  if (changed('url')) { const url = after.url.trim() && normalizeUrl(after.url.trim()); if (!url) patch.url = null; else if (isWebLink(url)) patch.url = url }
  return patch
}
