import { createCatalog } from '../src/bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../src/bring/catalog-fallback.ts'
import { parseLine } from '../src/core/import.ts'
import type { Ingredient, PlanEntry, Recipe } from '../src/core/types.ts'
import { formatAmount } from '../src/core/units.ts'

export const catalog = createCatalog(FALLBACK_ARTICLES)
export const ing = (lines: string): Ingredient[] => lines.trim().split('\n').map((l) => parseLine(l)!)
export const recipe = (title: string, servings: number, lines: string): Recipe => ({ id: title, title, source: 'own', servings, ingredients: ing(lines) })
export const entry = (id: string, date: string, title: string, servings?: number): PlanEntry => ({ id, date, title, recipeId: title, ...(servings && { servings }) })
export const text = (i?: Ingredient) => (i ? [i.name, i.amount && formatAmount(i.amount), i.note].filter(Boolean).join(' | ') : '')
