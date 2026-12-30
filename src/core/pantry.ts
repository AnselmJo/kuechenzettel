// Vorräte: was fehlt, was läuft ab, was wurde verbraucht oder gekauft.
import type { Catalog } from '../bring/catalog.ts'
import { nameKey } from './names.ts'
import { convert, onePack, stateOf } from './stock.ts'
import type { Written } from './reconcile.ts'
import type { Amount, BringItem, Ingredient, PantryItem, Recipe } from './types.ts'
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

// ── Nach dem Einkauf ────────────────────────────────────────────────────────
// Gekauft wurde, was wir auf die Liste gesetzt haben und dort jetzt fehlt. Gerechnet in üblichen Packungen
export interface ListBook { sendId?: string | undefined; written: Written[]; open: BringItem[] } // je Bring!-Liste
export interface Bought { itemId: string; name: string; amount: Amount; sendId: string; item?: PantryItem }
export type Stored = Record<string, string> // schon beantwortet: Artikel und die Übergabe, zu der die Antwort gehört

export const answered = (stored: Stored, itemId: string, sendId?: string) => Object.hasOwn(stored, itemId) && (!sendId || stored[itemId] === sendId)
export function restock(books: ListBook[], items: PantryItem[], stored: Stored, catalog: Catalog): Bought[] {
  return books.flatMap(({ sendId, written, open }) => {
    const still = new Set(open.map((i) => nameKey(i.itemId)))
    return written.filter((w) => !still.has(nameKey(w.itemId)) && !answered(stored, w.itemId, sendId)).flatMap((w): Bought[] => {
      const name = catalog.label(w.itemId), item = items.find((p) => same(catalog, p.name, name)), pack = onePack(name), wanted = w.parts.flatMap((p) => p.amounts)[0], need = wanted && convert(name, wanted, pack)
      if (item?.always) return []
      return [{ itemId: w.itemId, name, amount: { ...pack, value: Math.max(1, Math.ceil((need && !wanted.spoon ? need.value : 0) / pack.value - 1e-9)) * pack.value }, sendId: sendId ?? '', ...(item && { item }) }]
    })
  })
}
// Merkt sich die Antwort, und vergisst, was keine Übergabe mehr kennt. sent: alles Gesendete des Haushalts, auch von Listen, die dieses Handy nicht sieht
export function answer(stored: Stored, shown: Bought[], sent: Written[]): Record<string, string | null> {
  const known = new Set(sent.map((w) => w.itemId)), now = Object.fromEntries(shown.filter((b) => b.itemId.length <= 80).map((b) => [b.itemId, b.sendId]))
  return { ...Object.fromEntries(Object.keys(stored).filter((id) => !known.has(id)).map((id) => [id, null])), ...now }
}
// Dazulegen: gleiche Einheit wird addiert, sonst umgerechnet, sonst zählt das Neue
export function stockUp(item: PantryItem | undefined, name: string, more: Amount): Pick<PantryItem, 'name' | 'state'> & { amount: Amount } {
  const extra = item?.amount && convert(name, more, item.amount), amount = extra && item.amount ? { ...item.amount, value: item.amount.value + extra.value } : more
  return { name: item?.name ?? name, amount, state: stateOf(amount, item?.minimum) }
}
