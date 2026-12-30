// Verlauf gebündelt: was jemand in einem Rutsch macht, ist ein Eintrag mit allen Dingen darin.
import { nameKey } from './names.ts'

export type Area = 'plan' | 'recipe' | 'pantry' | 'bring' | 'list' | 'direct' | 'other' // direct: jemand hat es in der Bring!-App geändert, bring: gesendet, list: auf der Liste geändert oder abgehakt
export interface HistoryRow { seq: number; at: number; by: string; label: string; area: Area; items: string[]; undone: boolean; canUndo: boolean; send?: { list: string; id: string } } // send: diese Übergabe lässt sich zurücknehmen
export interface Bundle { key: number; by: string; at: number; area: Area; items: string[]; rows: HistoryRow[]; undone: boolean; canUndo: boolean }

const PAUSE = 15 * 60_000 // nach einer Viertelstunde Ruhe beginnt etwas Neues

// rows: neueste zuerst
export function bundle(rows: HistoryRow[]): Bundle[] {
  const out: Bundle[] = []
  for (const row of rows) {
    const last = out.at(-1), oldest = last?.rows.at(-1)
    if (last && oldest && last.by === row.by && last.area === row.area && last.undone === row.undone && oldest.at - row.at < PAUSE && (!(row.area === 'other' || row.area === 'direct') || row.label === oldest.label)) {
      last.rows.push(row)
      last.items = [...new Set([...last.items, ...row.items])]
      last.canUndo ||= row.canUndo
    } else out.push({ key: row.seq, by: row.by, at: row.at, area: row.area, items: [...new Set(row.items)], rows: [row], undone: row.undone, canUndo: row.canUndo })
  }
  return out
}

export interface Direct { type: 'added' | 'changed' | 'removed'; by: string; at: number; items: string[] }
const SAID = { added: 'dazugeschrieben', changed: 'geändert', removed: 'abgehakt' }, NEAR = 10 * 60_000, DAY = 24 * 60 * 60_000
// Was jemand direkt in Bring! gemacht hat, kommt dazu. Was von uns kam, meldet Bring! auch, das steht aber schon da
export function withDirect(rows: HistoryRow[], direct: Direct[]): HistoryRow[] {
  const ours = rows.filter((r) => r.area === 'bring' || r.area === 'list').map((r) => ({ from: r.at - NEAR, to: r.at + (r.undone ? DAY : NEAR), keys: new Set(r.items.map(nameKey)) })) // Zurückgenommenes meldet Bring! später als Änderung
  const extra = direct.flatMap((d, i): HistoryRow[] => {
    const items = d.items.filter((name) => !ours.some((o) => d.at >= o.from && d.at <= o.to && o.keys.has(nameKey(name))))
    return items.length ? [{ seq: -d.at - i / 1000, at: d.at, by: d.by, label: SAID[d.type], area: 'direct', items, undone: false, canUndo: false }] : []
  })
  return [...rows, ...extra].sort((a, b) => b.at - a.at)
}
