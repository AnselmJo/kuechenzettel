// Der häufigste Fall: nur ein Name, höchstens ein Link. Daraus wird ein Gericht, keine Einkaufszutat.
import { readCourse, type Course } from './course.ts'
import type { PlanEntry, Recipe } from './types.ts'

export interface Dish { title: string; url?: string; course?: Course }
const LINK = /https?:\/\/[^\s<>"')\]|]+/i
const LABEL = /^(?:rezept(?:name|titel)?|gericht|essen|titel)\s*[:–-]\s*/i
const MARK = /^\s*(?:[-*•–—·▢☐☑✓✔□#>]|\[[ xX]?\]|\d{1,2}[.)](?=\s))+\s*/

// Apps schicken beim Teilen einen Satz mit: „Schau dir … an, das ich auf Cookidoo gefunden habe: Linsencurry“. Der Wortlaut hängt von App und Sprache ab.
// Verlass ist nur darauf, dass er die Seite nennt. Ein Gericht heißt so nicht, und der Name steht höchstens noch hinter dem nächsten Doppelpunkt
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const siteOf = (url: string) => { const labels = URL.canParse(url) ? new URL(url).hostname.split('.').slice(0, -1) : []; return labels.includes('cookidoo') ? 'cookidoo' : squash(labels.reverse().find((l) => l.length > 3) ?? '') }
export function nameIn(text: string, url: string): string {
  const site = siteOf(url), parts = text.slice(0, 1000).split(/(?<=[:：])/), at = site ? parts.findIndex((_, i) => squash(parts.slice(0, i + 1).join('')).includes(site)) : -1
  if (at < 0) return text
  return parts.slice(at + 1).join('').trim() || (/[:：]\s*$/.test(text) || text.trim().split(/\s+/).length > 3 ? '' : text)
}

export function readDish(line: string): Dish | undefined {
  const link = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/i.exec(line)
  const found = link?.[2] ?? LINK.exec(line)?.[0].replace(/[.,;:!?]+$/, ''), url = found && URL.canParse(found) ? found : undefined
  const text = (link ? line.replace(link[0], link[1]!) : line.replace(LINK, '')).replace(/[*_`]{1,3}/g, '').replace(MARK, '').trim()
  const { course, rest } = readCourse((url ? nameIn(text, url) : text).replace(LABEL, ''))
  const title = rest.replace(LABEL, '').replace(/\s+/g, ' ').replace(/[\s:–-]+$/, '').trim().slice(0, 120)
  return title || url ? { title, ...(url && { url }), ...(course && { course }) } : undefined
}

// Je Zeile ein Gericht. Steht ein Link allein, gehört er zur Zeile davor
export function parseDishes(text: string): Dish[] {
  const out: Dish[] = []
  for (const line of text.split(/\r?\n/)) {
    const dish = line.trim() ? readDish(line) : undefined
    if (!dish) continue
    const last = out.at(-1)
    if (!dish.title && last && !last.url) last.url = dish.url!
    else out.push(dish)
  }
  return out
}

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')

// Rezepte durchsehen: gesucht wird in Name, Schlagwörtern und Zutaten.
// Lange nicht Gegessenes steht oben. Es zählt, was gekocht wurde, und was an einem vergangenen Tag im Plan stand
export type Shelf = 'favorites' | 'quick' | undefined
export function browse<R extends Recipe & { id: string }>(recipes: R[], plan: PlanEntry[], today: string, { query = '', shelf, byName = false }: { query?: string; shelf?: Shelf; byName?: boolean } = {}): R[] {
  const words = fold(query).split(/\s+/).filter(Boolean), last = new Map<string, string>()
  for (const e of plan) if (e.recipeId && e.date && e.date < today && e.date > (last.get(e.recipeId) ?? '')) last.set(e.recipeId, e.date)
  const eaten = (r: R) => [r.lastCooked ?? '', last.get(r.id) ?? ''].sort()[1]!
  const fits = (r: R) => (shelf === 'favorites' ? Boolean(r.favorite) : shelf === 'quick' ? (r.minutes ?? 999) <= 30 || Boolean(r.tags?.includes('schnell')) : true)
  const text = (r: R) => fold([r.title, ...(r.tags ?? []), ...r.ingredients.map((i) => i.name)].join(' '))
  return recipes.filter((r) => fits(r) && words.every((w) => text(r).includes(w))).sort((a, b) => (byName ? 0 : eaten(a).localeCompare(eaten(b))) || a.title.localeCompare(b.title, 'de'))
}

export interface Suggested { title: string; recipeId?: string; url?: string; count: number }
// Beim Tippen: Rezepte und alles, was schon einmal geplant war. Häufiges und lange nicht Gegessenes zuerst
export function suggest(query: string, recipes: (Recipe & { id: string })[], plan: PlanEntry[], limit = 8): Suggested[] {
  const q = fold(query.trim()), found = new Map<string, Suggested & { last: string }>()
  for (const r of recipes) if (!r.blocked) found.set(fold(r.title), { title: r.title, recipeId: r.id, ...(r.url && { url: r.url }), count: 0, last: r.lastCooked ?? '' })
  for (const e of plan) {
    if (!e.date) continue
    const key = fold(e.title), hit = found.get(key) ?? { title: e.title, count: 0, last: '', ...(e.recipeId && { recipeId: e.recipeId }) }
    if (recipes.some((r) => r.blocked && (r.id === e.recipeId || fold(r.title) === key))) continue
    found.set(key, { ...hit, count: hit.count + 1, last: e.date > hit.last ? e.date : hit.last })
  }
  const place = (t: string) => { const f = fold(t); return !q ? 0 : f.startsWith(q) ? 0 : f.split(/[\s-]+/).some((w) => w.startsWith(q)) ? 1 : f.includes(q) ? 2 : 9 }
  return [...found.values()].filter((s) => place(s.title) < 9).sort((a, b) => place(a.title) - place(b.title) || (q ? b.count - a.count : 0) || a.last.localeCompare(b.last) || a.title.localeCompare(b.title, 'de')).slice(0, limit).map(({ last: _last, ...s }) => s)
}
