// Wege durch die App. Jede Seite bekommt dieselben.
import type { Need } from '../core/demand.ts'
export type Tab = 'week' | 'recipes' | 'shopping' | 'pantry'
// Etwas, das noch einen Tag sucht: Gerichte aus dem Plan (ids) oder ein Rezept
export interface Placing { title: string; ids?: string[]; recipeId?: string; servings?: number }
export const IDEAS = 'ideen'
// Vor dem Senden durchgehen: die Planung der nächsten Tage, oder diese Zutaten
export type Checking = { days: number } | { needs: Need[] }
export interface Go {
  tab: (t: Tab) => void
  check: (what: Checking) => void
  edit: (recipe: string) => void
  dish: (of: { entry?: string; recipe?: string }) => void
  paste: (text?: string, list?: string) => void // list: diese Liste ist gerade offen
  open: (sheet: 'season' | 'ideas' | 'history' | 'settings' | 'lists' | 'phone' | 'bought' | undefined) => void
  day?: string | undefined // diesen Tag zeigt die Woche zuerst
  place: (what: Placing | undefined) => void
  placing?: Placing | undefined
  type: (where: string | undefined) => void // an diesem Tag ein Gericht tippen, IDEAS = ohne Tag
  typing?: string | undefined
}
