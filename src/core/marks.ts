// Markierungen aus Bring!: dringend, Angebot, wenn's passt. Mehrere zugleich sind erlaubt.
import { nameKey } from './names.ts'

export type Mark = 'urgent' | 'discounted' | 'convenient'
export const MARKS: { id: Mark; name: string }[] = [{ id: 'urgent', name: 'Dringend' }, { id: 'discounted', name: 'Angebot' }, { id: 'convenient', name: 'Wenn’s passt' }]
export const markNames = (marks: Mark[]) => MARKS.filter((m) => marks.includes(m.id)).map((m) => m.name)
export const joinMarks = (...lists: (Mark[] | undefined)[]): Mark[] => { const all = lists.flatMap((l) => l ?? []); return MARKS.map((m) => m.id).filter((id) => all.includes(id)) }
export const flipMark = (marks: Mark[], mark: Mark): Mark[] => joinMarks(marks.includes(mark) ? marks.filter((m) => m !== mark) : [...marks, mark])

// Feste Markierung je Artikel: gespeichert als Text, „urgent,discounted“
type Fixed = Record<string, string>
export const readMarks = (text = ''): Mark[] => joinMarks(text.split(',') as Mark[])
export const fixedMarks = (fixed: Fixed, itemId: string): Mark[] => readMarks(Object.entries(fixed).find(([name]) => nameKey(name) === nameKey(itemId))?.[1])
export const fixMarks = (fixed: Fixed, itemId: string, marks: Mark[]): Fixed => ({ ...Object.fromEntries(Object.entries(fixed).filter(([name]) => nameKey(name) !== nameKey(itemId))), ...(marks.length && { [itemId]: joinMarks(marks).join(',') }) })
