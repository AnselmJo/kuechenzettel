// Ausgeben, was eine KI, eine Tabelle oder ein Mensch gut lesen kann.
// Alles davon liest das Importfeld auch wieder ein.
import { courseName, type Course } from './course.ts'
import type { BringItem, Ingredient, PantryItem, Recipe } from './types.ts'
import { formatAmount } from './units.ts'

export type ListFormat = 'text' | 'markdown' | 'csv' | 'json'
export interface ExportList { name: string; items: { name: string; spec: string }[] }

export const listFromBring = (name: string, items: BringItem[], label: (id: string) => string): ExportList => ({ name, items: items.map((i) => ({ name: label(i.itemId), spec: i.specification })) })

const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s)
export function exportLists(lists: ExportList[], format: ListFormat): string {
  if (format === 'json') return JSON.stringify(lists, null, 2)
  if (format === 'csv') return ['Liste;Artikel;Untertitel', ...lists.flatMap((l) => l.items.map((i) => [l.name, i.name, i.spec].map(cell).join(';')))].join('\n')
  if (format === 'markdown') return lists.map((l) => `## ${l.name}\n\n${l.items.map((i) => `- [ ] ${i.name}${i.spec ? ` (${i.spec})` : ''}`).join('\n')}`).join('\n\n')
  return lists.map((l) => `# ${l.name}\n${l.items.map((i) => (i.spec ? `${i.name} | ${i.spec}` : i.name)).join('\n')}`).join('\n\n')
}

export const ingredientLine = (i: Ingredient) => [i.name, [i.amount && formatAmount(i.amount), i.note, i.prep].filter(Boolean).join(', ')].filter(Boolean).join(' | ')

export const exportRecipe = (r: Recipe) => [
  `Rezept: ${r.title}`, r.servings && `Portionen: ${r.servings}`, r.minutes && `Zeit: ${r.minutes} Min.`, r.difficulty && `Schwierigkeit: ${r.difficulty}`,
  r.tags?.length && `Kategorien: ${r.tags.join(', ')}`, r.url && `Link: ${r.url}`, 'Zutaten:', ...r.ingredients.map(ingredientLine), ...(r.steps?.length ? ['Zubereitung:', ...r.steps.map((s, i) => `${i + 1}. ${s}`)] : []),
].filter(Boolean).join('\n')

const DAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
export const dayName = (iso: string) => DAY[new Date(`${iso}T12:00:00Z`).getUTCDay()]!
export const exportWeek = (days: { date: string; title: string; url?: string; course?: Course }[]) => days.map((d) => `${dayName(d.date)}, ${d.date.slice(8)}.${d.date.slice(5, 7)}.: ${d.course && d.course !== 'main' ? `${courseName(d.course)}: ` : ''}${d.url ? `[${d.title}](${d.url})` : d.title}`).join('\n')

const STATE = { have: 'da', low: 'knapp', out: 'leer' }
export const exportPantry = (items: PantryItem[]) => items.map((p) => `${p.name} | ${[p.amount && formatAmount(p.amount), STATE[p.state], p.expires && `haltbar bis ${p.expires.slice(8)}.${p.expires.slice(5, 7)}.${p.expires.slice(0, 4)}`].filter(Boolean).join(', ')}`).join('\n')
