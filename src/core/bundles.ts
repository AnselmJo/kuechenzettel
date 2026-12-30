// Verlauf gebündelt: was jemand in einem Rutsch macht, ist ein Eintrag mit allen Dingen darin.
export type Area = 'plan' | 'recipe' | 'pantry' | 'bring' | 'list' | 'other' // bring: gesendet, list: auf der Liste geändert oder abgehakt
export interface HistoryRow { seq: number; at: number; by: string; label: string; area: Area; items: string[]; undone: boolean; canUndo: boolean; send?: { list: string; id: string } } // send: diese Übergabe lässt sich zurücknehmen
export interface Bundle { key: number; by: string; at: number; area: Area; items: string[]; rows: HistoryRow[]; undone: boolean; canUndo: boolean }

const PAUSE = 15 * 60_000 // nach einer Viertelstunde Ruhe beginnt etwas Neues

// rows: neueste zuerst
export function bundle(rows: HistoryRow[]): Bundle[] {
  const out: Bundle[] = []
  for (const row of rows) {
    const last = out.at(-1), oldest = last?.rows.at(-1)
    if (last && oldest && last.by === row.by && last.area === row.area && last.undone === row.undone && oldest.at - row.at < PAUSE && (row.area !== 'other' || row.label === oldest.label)) {
      last.rows.push(row)
      last.items = [...new Set([...last.items, ...row.items])]
      last.canUndo ||= row.canUndo
    } else out.push({ key: row.seq, by: row.by, at: row.at, area: row.area, items: [...new Set(row.items)], rows: [row], undone: row.undone, canUndo: row.canUndo })
  }
  return out
}
