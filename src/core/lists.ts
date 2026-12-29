// Mehrere Einkaufslisten: Artikel mit fester Liste gehen dorthin, alles andere auf die gewählte.
import type { Catalog } from '../bring/catalog.ts'
import { nameKey } from './names.ts'

// assign: Schlüssel des Artikels -> Liste. known: Listen, die diese Person wirklich hat
export function splitByList<T extends { itemId: string }>(items: T[], target: string, assign: Record<string, string>, known: string[]): { listUuid: string; items: T[] }[] {
  const out = new Map<string, T[]>()
  for (const item of items) {
    const fixed = assign[nameKey(item.itemId)], list = fixed && known.includes(fixed) ? fixed : target
    out.set(list, [...(out.get(list) ?? []), item])
  }
  return [...out].map(([listUuid, items]) => ({ listUuid, items }))
}
export const assignKey = (name: string, catalog: Catalog) => nameKey(catalog.find(name).itemId)
