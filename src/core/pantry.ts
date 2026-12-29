// Vorräte: was fehlt, was läuft ab, was wurde verbraucht oder gekauft.
import type { Catalog } from '../bring/catalog.ts'
import { nameKey } from './names.ts'
import { convert, onePack, stateOf } from './stock.ts'
import type { Written } from './reconcile.ts'
import type { BringItem, Ingredient, PantryItem, Recipe } from './types.ts'
import { sameKind, scaleAmount } from './units.ts'

const same = (catalog: Catalog, a: string, b: string) => nameKey(catalog.find(a).itemId) === nameKey(catalog.find(b).itemId)

// Was immer da ist, wird nie gekauft
const lack = (p: PantryItem): Ingredient | undefined => {
  if (p.always) return undefined
  if (p.minimum && p.amount && sameKind(p.minimum, p.amount)) return p.amount.value < p.minimum.value ? { name: p.name, amount: { ...p.minimum, value: p.minimum.value - p.amount.value } } : undefined
  return p.state === 'have' ? undefined : { name: p.name, amount: p.minimum ?? onePack(p.name) }
}
export const missing = (items: PantryItem[]): Ingredient[] => items.flatMap((p) => lack(p) ?? [])

const daysTo = (iso: string, today: string) => Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000)
export const expiring = (items: PantryItem[], today: string, days = 5) =>
  items.filter((p) => p.state !== 'out' && p.expires && daysTo(p.expires, today) <= days).sort((a, b) => a.expires!.localeCompare(b.expires!))
export const expiryText = (iso: string, today: string): string => {
  const n = daysTo(iso, today)
  return n > 1 ? `noch ${n} Tage` : n === 1 ? 'noch 1 Tag' : n === 0 ? 'nur noch heute' : n === -1 ? 'seit gestern abgelaufen' : `seit ${-n} Tagen abgelaufen`
}
// Jeder Vorrat steht genau einmal da: erst was fehlt, sonst was bald weg muss, sonst der Rest
export function shelves(items: PantryItem[], today: string, days: number): { soon: PantryItem[]; missing: PantryItem[]; rest: PantryItem[] } {
  const all = [...items].sort((a, b) => a.name.localeCompare(b.name, 'de')), gone = all.filter((p) => lack(p)), soon = expiring(all.filter((p) => !gone.includes(p)), today, days)
  return { soon, missing: gone, rest: all.filter((p) => !gone.includes(p) && !soon.includes(p)) }
}

// Vorschlag nach dem Kochen. Wird erst nach Bestätigung übernommen.
export function consumption(recipe: Recipe, factor: number, items: PantryItem[], catalog: Catalog): { id: string; name: string; patch: Partial<PantryItem> }[] {
  return items.flatMap((p): { id: string; name: string; patch: Partial<PantryItem> }[] => {
    if (p.always || p.state === 'out') return []
    const used = recipe.ingredients.find((i) => same(catalog, i.name, p.name))
    if (!used) return []
    if (p.amount && used.amount?.spoon && !sameKind(p.amount, used.amount)) return [] // ein Löffel fällt nicht auf
    const eaten = p.amount && used.amount && convert(p.name, scaleAmount(used.amount, factor), p.amount)
    if (p.amount && eaten) {
      const left = p.amount.value - eaten.value
      return [{ id: p.id, name: p.name, patch: { amount: { ...p.amount, value: Math.max(0, left) }, state: stateOf({ ...p.amount, value: left }, p.minimum) } }]
    }
    if (p.amount) return [] // nicht vergleichbar: lieber nichts raten
    return [{ id: p.id, name: p.name, patch: { state: p.state === 'have' ? ('low' as const) : ('out' as const) } }]
  })
}

// Nach dem Einkauf: was wir auf die Liste gesetzt haben und dort jetzt fehlt, wurde gekauft.
export const bought = (written: Written[], purchase: BringItem[]): Written[] => {
  const open = new Set(purchase.map((i) => i.itemId))
  return written.filter((w) => !open.has(w.itemId))
}
