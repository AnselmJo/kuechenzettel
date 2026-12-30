// Aus den Textstücken eines PDFs Zeilen machen. Ein PDF kennt keine Zeilen, nur Stücke mit einer Stelle auf der Seite.
import { readAmount } from './units.ts'

export interface Piece { str: string; x: number; y: number; width: number; size: number }

// Zwei Spalten, etwa links Zutaten und rechts Zubereitung: Trennt ein leerer Streifen die Seite, wird erst links gelesen, dann rechts
function columns(pieces: Piece[]): Piece[][] {
  const left = Math.min(...pieces.map((p) => p.x)), right = Math.max(...pieces.map((p) => p.x + p.width)), wide = right - left
  for (let cut = left + wide * 0.25; cut < left + wide * 0.75; cut += wide / 100) {
    const across = pieces.filter((p) => p.x < cut + 4 && p.x + p.width > cut - 4), a = pieces.filter((p) => p.x + p.width <= cut - 4), b = pieces.filter((p) => p.x >= cut + 4)
    if (a.length < 4 || b.length < 4) continue
    const top = Math.max(...b.map((p) => p.y)), body = a.filter((p) => p.y <= top + 2)
    if (body.length < 4 || across.some((p) => p.y <= top + 2)) continue // nur Überschriften darüber dürfen über beide Spalten gehen
    if (body.filter((p) => readAmount(p.str)?.rest === '').length > body.length * 0.6) continue // links stehen nur Mengen: eine Tabelle, die Namen gehören dazu
    return [pieces.filter((p) => p.y > top + 2), body, b]
  }
  return [pieces]
}

function lines(pieces: Piece[]): string[] {
  const rows: Piece[][] = []
  for (const p of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) { const row = rows.at(-1); if (row && Math.abs(row[0]!.y - p.y) < Math.max(2, p.size * 0.4)) row.push(p); else rows.push([p]) }
  return rows.map((row) => row.sort((a, b) => a.x - b.x).reduce((text, p, i) => { const last = row[i - 1], gap = last ? p.x - last.x - last.width : 0; return text + (last && gap > p.size * 0.15 ? ' ' : '') + p.str }, '').replace(/\s+/g, ' ').trim()).filter(Boolean)
}

export const pageText = (pieces: Piece[]): string => {
  const filled = pieces.filter((p) => p.str.trim())
  return filled.length ? columns(filled).flatMap(lines).filter((l) => !/^(?:seite\s*)?\d{1,3}(?:\s*(?:\/|von)\s*\d{1,3})?$/i.test(l)).join('\n').replace(/(\p{Ll})[-\u00ad]\n(?=\p{Ll})/gu, '$1') : ''
}
