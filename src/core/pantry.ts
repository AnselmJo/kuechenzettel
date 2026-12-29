// Vorräte: was fehlt, was läuft ab, was wurde verbraucht oder gekauft.
import type { Catalog } from '../bring/catalog.ts'
import type { NeedSource } from './demand.ts'
import { nameKey } from './names.ts'
import { convert, onePack, stateOf } from './stock.ts'
import type { Written } from './reconcile.ts'
import type { BringItem, Ingredient, PantryItem, Recipe } from './types.ts'
import { sameKind, scaleAmount } from './units.ts'

const same = (catalog: Catalog, a: string, b: string) => nameKey(catalog.find(a).itemId) === nameKey(catalog.find(b).itemId)

export function missing(items: PantryItem[]): Ingredient[] {
  return items.flatMap((p): Ingredient[] => {
    if (p.minimum && p.amount && sameKind(p.minimum, p.amount)) return p.amount.value < p.minimum.value ? [{ name: p.name, amount: { ...p.minimum, value: p.minimum.value - p.amount.value } }] : []
    return p.state === 'have' ? [] : [{ name: p.name, amount: p.minimum ?? onePack(p.name) }]
  })
}
export const missingSource = (items: PantryItem[]): NeedSource => ({ id: 'vorrat', dish: 'Vorrat', ingredients: missing(items) })

export const expiring = (items: PantryItem[], today: string, days = 5) => {
  const until = new Date(Date.parse(`${today}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  return items.filter((p) => p.state !== 'out' && p.expires && p.expires <= until).sort((a, b) => a.expires!.localeCompare(b.expires!))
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
