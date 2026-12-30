// Saisonkalender Deutschland: Monate frisch vom Feld und Monate aus dem Lager (1 bis 12).
// Zusammengetragen und verglichen am 29.12.2026 aus hamburg.de (Wochenmärkte), Verbraucherzentrale,
// gartenjournal.net, t-online und HUK. Wo die Quellen abweichen, gilt der engere Zeitraum.
// Am 30.12.2026 gegen den Kalender des Bundeszentrums für Ernährung geprüft: geändert ist nur, was dort und bei der Verbraucherzentrale gleich steht.
import { nameKey } from './names.ts'

export type Kind = 'veg' | 'fruit'
export interface Season { name: string; kind: Kind; fresh: number[]; stored: number[] }
export type Availability = 'fresh' | 'stored' | 'none'

const span = (text: string): number[] => {
  if (!text) return []
  return text.split(',').flatMap((part) => {
    const [from, to = from] = part.split('-').map(Number) as [number, number?]
    const out: number[] = []
    for (let m = from; ; m = (m % 12) + 1) { out.push(m); if (m === to) return out }
  })
}
const rows = (kind: Kind, table: string): Season[] => table.trim().split('\n').map((l) => { const [name, fresh = '', stored = ''] = l.split('|').map((c) => c.trim()); return { name: name!, kind, fresh: span(fresh), stored: span(stored) } })

export const SEASONS: Season[] = [
  ...rows('veg', `
Auberginen | 7-10
Bärlauch | 3-5
Blumenkohl | 5-11
Brokkoli | 6-11
Champignons | 1-12
Chicorée | 10-3
Chinakohl | 5-11 | 12-3
Eisbergsalat | 5-10
Endiviensalat | 8-11
Erbsen | 6-8
Feldsalat | 10-3
Fenchel | 6-11
Frühlingszwiebeln | 5-11
Grüne Bohnen | 6-10
Grünkohl | 10-3
Gurke | 6-9
Kartoffeln | 6-10 | 11-5
Knollensellerie | 9-11 | 12-3
Kohlrabi | 5-11
Kopfsalat | 4-10
Kürbis | 7-10 | 11-12
Lauch | 7-4
Mais | 7-10
Mangold | 5-11
Möhren | 7-11 | 12-3
Paprika | 7-10
Pastinaken | 10-2
Petersilienwurzel | 10-2
Radieschen | 4-10
Rhabarber | 4-6
Rosenkohl | 10-3
Rote Bete | 7-11 | 12-3
Rotkohl | 6-11 | 12-3
Rucola | 4-11
Schwarzwurzeln | 10-3
Spargel | 4-6
Spinat | 3-11
Spitzkohl | 5-11
Staudensellerie | 6-11
Steckrüben | 9-12 | 1-3
Tomaten | 7-10
Topinambur | 10-3
Weißkohl | 6-11 | 12-5
Wirsing | 6-2
Zucchini | 6-10
Zwiebeln | 7-10 | 11-6`),
  ...rows('fruit', `
Äpfel | 8-11 | 12-7
Aprikosen | 7-8
Birnen | 8-10 | 11-2
Brombeeren | 7-9
Erdbeeren | 5-7
Heidelbeeren | 6-8
Himbeeren | 6-8
Johannisbeeren | 6-8
Kirschen | 6-8
Mirabellen | 8-9
Pfirsiche | 8-9
Pflaumen | 7-10
Quitten | 10-11
Stachelbeeren | 6-7
Trauben | 9-10`),
]
const BY_KEY = new Map(SEASONS.map((s) => [nameKey(s.name), s]))

export const seasonOf = (name: string) => BY_KEY.get(nameKey(name))
export const availability = (s: Season, month: number): Availability => (s.fresh.includes(month) ? 'fresh' : s.stored.includes(month) ? 'stored' : 'none')
export const inSeason = (month: number, kind?: Kind) => SEASONS.filter((s) => s.fresh.includes(month) && (!kind || s.kind === kind))
export const fromStore = (month: number, kind?: Kind) => SEASONS.filter((s) => availability(s, month) === 'stored' && (!kind || s.kind === kind))
// Was im nächsten Monat neu dazukommt
export const comingSoon = (month: number) => SEASONS.filter((s) => s.fresh.includes((month % 12) + 1) && !s.fresh.includes(month))
// Hinweis am Rezept: nur was wirklich eine Saison hat, nicht was es immer gibt
export const seasonal = (ingredients: { name: string }[], month: number) => [...new Set(ingredients.flatMap((i) => { const s = seasonOf(i.name); return s && s.fresh.length < 12 && s.fresh.includes(month) ? [s.name] : [] }))]
