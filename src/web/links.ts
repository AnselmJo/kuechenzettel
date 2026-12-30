// Links im Hintergrund lesen: Titel, Bild und Zutaten der Seite. Klappt es nicht, bleibt still der Link.
import { unsuitable, type Diet } from '../core/diet.ts'
import { linkPatch, needsName } from '../core/plan.ts'
import type { Change } from '../core/sync.ts'
import type { Recipe } from '../core/types.ts'
import { store } from './store.ts'

const pages = new Map<string, Promise<Recipe | undefined>>()
export const readLink = (url: string): Promise<Recipe | undefined> => {
  if (!pages.has(url)) pages.set(url, store.backend.readRecipe(url).catch((error: unknown) => { if ((error as { kind?: string }).kind !== 'unreadable') pages.delete(url); return undefined })) // Netzfehler später noch einmal
  return pages.get(url)!
}

export const loading = new Set<string>() // Rezepte, deren Seite gerade gelesen wird
async function fill(id: string, url: string) {
  loading.add(id); store.changed()
  const page = await readLink(url), known = store.recipeMap.get(id)
  loading.delete(id)
  const records = page && known ? linkPatch(known, page, store.plan) : []
  if (records.length) store.do(`${page!.title} geladen`, records); else store.changed()
  // Nur ein Hinweis: gemerkt ist es trotzdem
  const wrong = known && !known.ingredients.length && page ? unsuitable(page.ingredients.map((i) => i.name), store.settings.diet as Diet) : []
  if (wrong.length) store.say(`${page!.title} ist nicht ${store.settings.diet}: ${wrong.slice(0, 3).join(', ')}`)
}
// Nach dem Eintragen: neue Rezepte, die bisher nur ein Link sind
export const fillLinks = (records: Change['records']) => { for (const { type, id, patch } of records) if (type === 'recipe' && typeof patch?.url === 'string' && !(patch.ingredients as unknown[] | undefined)?.length) void fill(id, patch.url) }
// Beim Start: was noch keinen richtigen Namen hat, höchstens fünf auf einmal
export const retryLinks = () => { for (const r of store.recipes.filter(needsName).slice(0, 5)) void fill(r.id, r.url!) }
