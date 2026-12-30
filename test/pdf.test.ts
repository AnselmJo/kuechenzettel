// Text aus einem PDF: Stücke mit Stellen werden zu Zeilen, die das Einfügen versteht
import { describe, expect, it } from 'vitest'
import { parseImport } from '../src/core/import.ts'
import { pageText, type Piece } from '../src/core/pdf.ts'

const at = (str: string, x: number, y: number): Piece => ({ str, x, y, width: str.length * 5, size: 10 })
const read = (pieces: Piece[]) => parseImport(pageText(pieces), { today: '2026-12-30' })

describe('PDF lesen', () => {
  it('Stücke derselben Zeile gehören zusammen, egal in welcher Reihenfolge', () => {
    expect(pageText([at('Kartoffeln', 90, 700), at('1 kg', 50, 700.4), at('Suppe', 50, 730), at('2 Möhren', 50, 685)])).toBe('Suppe\n1 kg Kartoffeln\n2 Möhren')
  })
  it('einzelne Buchstaben ohne Lücke bleiben ein Wort', () => expect(pageText([at('Kar', 50, 700), at('toffel', 65, 700)])).toBe('Kartoffel'))
  it('Trennstriche am Zeilenende und Seitenzahlen fallen weg', () => expect(pageText([at('Die Kartof-', 50, 700), at('feln schälen', 50, 685), at('Seite 1 von 2', 50, 20)])).toBe('Die Kartoffeln schälen'))
  it('leere Seite, nur ein Bild', () => expect(pageText([])).toBe(''))
  it('zwei Spalten: links Zutaten, rechts Zubereitung', () => {
    const left = ['Zutaten für 4 Personen', '1 kg Kartoffeln', '2 Möhren', '1 Zwiebel', '1 l Gemüsebrühe'], right = ['Zubereitung', 'Kartoffeln schälen.', 'Möhren schneiden.', 'Alles kochen.', 'Abschmecken.']
    const got = read([at('Omas Kartoffelsuppe mit sehr langem Namen bis nach rechts', 50, 750), ...left.map((s, i) => at(s, 50, 700 - i * 15)), ...right.map((s, i) => at(s, 300, 700 - i * 15))])
    expect(got).toMatchObject({ kind: 'recipes', recipes: [{ title: 'Omas Kartoffelsuppe mit sehr langem Namen bis nach rechts', servings: 4, ingredients: [{ name: 'Kartoffeln' }, { name: 'Möhren' }, { name: 'Zwiebel' }, { name: 'Gemüsebrühe' }], steps: ['Kartoffeln schälen.', 'Möhren schneiden.', 'Alles kochen.', 'Abschmecken.'] }] })
  })
  it('eine Spalte mit Menge und Name nebeneinander bleibt zeilenweise', () => {
    const rows = [['250 g', 'Mehl'], ['3', 'Eier'], ['1 Prise', 'Salz'], ['500 ml', 'Milch'], ['2 EL', 'Butter']] as const
    expect(pageText(rows.flatMap(([n, name], i) => [at(n, 50, 700 - i * 15), at(name, 110, 700 - i * 15)])).split('\n')[0]).toBe('250 g Mehl')
    const steps = ['Mehl sieben.', 'Eier schlagen.', 'Alles verrühren.', 'Ausbacken.'].map((s, i) => at(s, 330, 700 - i * 15)) // dazu rechts die Schritte
    expect(pageText([...rows.flatMap(([n, name], i) => [at(n, 50, 700 - i * 15), at(name, 110, 700 - i * 15)]), ...steps]).split('\n')).toEqual([...rows.map((r) => r.join(' ')), 'Mehl sieben.', 'Eier schlagen.', 'Alles verrühren.', 'Ausbacken.'])
  })
})
