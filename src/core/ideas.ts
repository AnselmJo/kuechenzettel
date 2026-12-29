// Vorschläge, was es geben könnte: eigene Rezepte, früher Gegessenes und eine Auswahl bekannter Gerichte.
// Ohne Zufall, damit es erklärbar bleibt. „Andere“ blättert weiter.
import type { Diet } from './diet.ts'
import { suggest } from './dishes.ts'
import { addDays } from './import.ts'
import { nameKey } from './names.ts'
import { seasonal } from './season.ts'
import type { PlanEntry, Recipe } from './types.ts'

export interface Idea { title: string; recipeId?: string; why?: string }

// Name, wer es isst (v vegan, g vegetarisch, f mit Fleisch oder Fisch), passende Monate
const KNOWN: [string, 'v' | 'g' | 'f', string?][] = [
  ['Kartoffelsuppe', 'v', '9-3'], ['Pizza', 'g'], ['Linsensuppe', 'v', '10-3'], ['Käsespätzle', 'g'], ['Gemüsecurry mit Reis', 'v'], ['Kürbissuppe', 'v', '9-12'], ['Ofenkartoffeln mit Kräuterquark', 'g'], ['Chili sin Carne', 'v'], ['Spargel mit Kartoffeln', 'g', '4-6'], ['Pfannkuchen', 'g'],
  ['Spaghetti mit Tomatensauce', 'v'], ['Grünkohl-Eintopf', 'v', '11-2'], ['Gemüselasagne', 'g'], ['Flammkuchen', 'g'], ['Risotto mit Pilzen', 'g', '8-11'], ['Falafel mit Salat', 'v'], ['Zucchini-Puffer', 'g', '6-9'], ['Rote-Linsen-Dal', 'v'], ['Kartoffelpuffer mit Apfelmus', 'g', '9-3'], ['Shakshuka', 'g'],
  ['Gefüllte Paprika', 'g', '7-10'], ['Wirsing-Pasta', 'g', '10-3'], ['Bratreis mit Gemüse', 'v'], ['Quiche mit Lauch', 'g', '9-4'], ['Gnocchi mit Spinat', 'g', '3-11'], ['Bohneneintopf', 'v'], ['Großer Salat mit Feta', 'g', '5-9'], ['Kaiserschmarrn', 'g'], ['Rosenkohl-Auflauf', 'g', '10-2'], ['Wraps mit Bohnen', 'v'],
  ['Tomatensuppe', 'v', '7-10'], ['Knödel mit Pilzrahm', 'g', '8-12'], ['Nudelauflauf', 'g'], ['Kohlrabi-Schnitzel', 'g', '5-10'], ['Asia-Nudeln mit Tofu', 'v'], ['Rotkohl mit Klößen', 'v', '10-2'], ['Raclette', 'g', '11-2'], ['Ratatouille', 'v', '7-9'], ['Milchreis mit Kirschen', 'g'], ['Brokkoli-Auflauf', 'g', '6-11'],
  ['Bärlauch-Nudeln', 'g', '3-5'], ['Kichererbsen-Curry', 'v'], ['Ofengemüse mit Feta', 'g'], ['Burger mit Gemüsebratling', 'g'], ['Minestrone', 'v', '6-10'], ['Pellkartoffeln mit Leinöl und Quark', 'g'], ['Mangold-Lasagne', 'g', '6-10'], ['Brotzeit', 'g'],
  ['Spaghetti Bolognese', 'f'], ['Hähnchen mit Ofengemüse', 'f'], ['Fischstäbchen mit Kartoffelpüree', 'f'], ['Lachs mit Spinat', 'f'], ['Gulasch', 'f', '10-3'], ['Frikadellen mit Kartoffelsalat', 'f'], ['Hühnersuppe', 'f', '10-3'], ['Königsberger Klopse', 'f'],
]
const inMonths = (range: string | undefined, month: number) => { if (!range) return true; const [a, b] = range.split('-').map(Number) as [number, number]; return a <= b ? month >= a && month <= b : month >= a || month <= b }
const fits = (kind: 'v' | 'g' | 'f', diet: Diet) => diet === 'alles' || kind === 'v' || (kind === 'g' && diet === 'vegetarisch')
const REST = 14 // so viele Tage Ruhe, bevor dasselbe wieder vorgeschlagen wird

export function ideas({ recipes, plan, today, diet, month, hidden = [], page = 0, count = 5 }: { recipes: (Recipe & { id: string })[]; plan: PlanEntry[]; today: string; diet: Diet; month: number; hidden?: string[]; page?: number; count?: number }): Idea[] {
  const near = plan.filter((e) => !e.date || e.date >= addDays(today, -REST)), busy = new Set([...near.map((e) => nameKey(e.title)), ...hidden.map(nameKey)]), used = new Set(near.map((e) => e.recipeId).filter(Boolean))
  const main = new Set(recipes.filter((r) => (r.course ?? 'main') !== 'main').map((r) => r.id)), fresh = new Map(recipes.map((r) => [r.id, seasonal(r.ingredients, month)[0]]))
  const own = suggest('', recipes, plan, 200).filter((s) => !busy.has(nameKey(s.title)) && !(s.recipeId && (used.has(s.recipeId) || main.has(s.recipeId))))
    .map((s): Idea => { const now = s.recipeId && fresh.get(s.recipeId); return { title: s.title, ...(s.recipeId && { recipeId: s.recipeId }), ...(now ? { why: `${now} hat Saison` } : s.count > 0 && { why: 'gab es länger nicht' }) } })
    .sort((a, b) => Number(Boolean(b.why?.endsWith('Saison'))) - Number(Boolean(a.why?.endsWith('Saison'))))
  const mine = new Set(own.map((s) => nameKey(s.title)))
  const known = KNOWN.filter(([title, kind, months]) => fits(kind, diet) && inMonths(months, month) && !busy.has(nameKey(title)) && !mine.has(nameKey(title)))
    .sort((a, b) => Number(Boolean(b[2])) - Number(Boolean(a[2]))).map(([title, , months]): Idea => ({ title, ...(months && { why: 'passt zur Jahreszeit' }) }))
  // Zwei eigene, dann ein bekanntes: so bleibt es vertraut und wird doch nicht langweilig
  const mixed: Idea[] = []
  for (let i = 0; own.length || known.length; i++) { const next = i % 3 === 2 ? known.shift() ?? own.shift() : own.shift() ?? known.shift(); mixed.push(next!) }
  if (mixed.length <= count) return mixed
  return Array.from({ length: count }, (_, i) => mixed[(page * count + i) % mixed.length]!)
}
