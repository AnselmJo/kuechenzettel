// Rezept bearbeiten: Text hin und zurück, ohne etwas zu verlieren
import { describe, expect, it } from 'vitest'
import { editPatch, readable, readIngredients, toForm } from '../src/core/edit.ts'
import { problemWith } from '../src/core/model.ts'
import type { Recipe } from '../src/core/types.ts'
import { ing } from './helpers.ts'

const tricky = ing('1 Zwiebel, ca. 60 g, halbiert\n200 g Möhren, in Stücken\n1 Dose stückige Tomaten, à 400 g\n2 TL Salz\n650 ml Milch\n3 Knoblauchzehen\n½ Bund Petersilie, gehackt\n1 Pck. Hefe\n6 Eier, Bio')
const r: Recipe = { id: 'x', title: 'Linsencurry', source: 'own', servings: 4, minutes: 30, tags: ['schnell'], url: 'https://example.org/curry', ingredients: [...ing('250 g Rote Linsen\n1 Dose Kokosmilch, cremig\n2 Zwiebeln, gewürfelt\n1 ½ EL Olivenöl'), { name: 'Salz', staple: true }], steps: ['Zwiebeln anschwitzen.', 'Alles 20 Minuten köcheln.'] }
const change = (more: Partial<ReturnType<typeof toForm>>) => { const form = toForm(r, 2), patch = editPatch(r, form, { ...form, ...more }); expect(problemWith([{ type: 'recipe', id: 'x', patch: Object.keys(patch).length ? patch : { title: 'x' } }])).toBeUndefined(); return patch }

describe('Rezept bearbeiten', () => {
  it('nichts geändert, nichts gespeichert', () => expect(change({})).toEqual({}))
  it('jede Zutat steht in einer Zeile und kommt gleich zurück', () => {
    for (const i of [...r.ingredients, ...tricky]) { const [back] = readIngredients(readable(i), []); expect([back!.name, back!.amount, back!.note, back!.prep]).toEqual([i.name, i.amount, i.note, i.prep]) }
  })
  it('eine Zeile geändert, eine dazu, eine weg: der Rest behält alles', () => {
    const got = change({ ingredients: '300 g Rote Linsen\n1 Dose Kokosmilch, cremig\nSalz\nSpinat 200 g' }).ingredients as Recipe['ingredients']
    expect(got.map(readable)).toEqual(['300 g Rote Linsen', '1 Dose Kokosmilch, cremig', 'Salz', '200 g Spinat']); expect(got[2]!.staple).toBe(true)
  })
  it('„3 Knoblauchzehen“ und „2 Zehen Knoblauch“ sind dieselbe Einheit', () => { const [a, b] = ing('3 Knoblauchzehen\n2 Zehen Knoblauch'); expect(a!.amount).toEqual({ ...b!.amount, value: 3 }) })
  it('Zwischenüberschriften sind keine Zutaten', () => expect(readIngredients('Für die Sauce:\n1 Zwiebel\n# Belag\nKäse', []).map((i) => i.name)).toEqual(['Zwiebel', 'Käse']))
  it('Schritte, Zeit, Schlagwörter, Schwierigkeit', () => expect(change({ steps: '1. Schneiden\n\n2) Kochen', minutes: '1 Std. 10 Min.', tags: 'schnell, Winter, schnell', difficulty: 'einfach' })).toEqual({ steps: ['Schneiden', 'Kochen'], minutes: 70, tags: ['schnell', 'Winter'], difficulty: 'einfach' }))
  it('geleert heißt gelöscht', () => expect(change({ steps: ' ', minutes: '', tags: '', url: '' })).toEqual({ steps: null, minutes: null, tags: null, url: null }))
  it('Unfug bei Zeit und Link ändert nichts', () => expect(change({ minutes: 'bald', url: 'javascript:alert(1)' })).toEqual({}))
  it('nur Schrittnummern fallen weg, keine Mengen, und Unverändertes bleibt', () => {
    expect(change({ steps: '1.500 ml Wasser kochen\n1.5 kg Kartoffeln schälen\n2. 500 g Mehl sieben\n3.Backen\nSchritt 4: Essen' }).steps).toEqual(['1.500 ml Wasser kochen', '1.5 kg Kartoffeln schälen', '500 g Mehl sieben', 'Backen', 'Essen'])
    const own: Recipe = { ...r, steps: ['1. Gang: Suppe', 'Rühren'] }, form = toForm(own, 2); expect(editPatch(own, form, { ...form, steps: `${form.steps}\nEssen` }).steps).toEqual(['1. Gang: Suppe', 'Rühren', 'Essen'])
  })
  it('eine zu lange Zeile wird gekürzt und verwirft nicht alles', () => {
    for (const line of ['x'.repeat(500), `2 kg Mehl, ${'sehr fein '.repeat(60)}`, `99999999999 g Mehl`, `Mehl (${'bio '.repeat(90)})`, 'a, '.repeat(900)]) expect((change({ ingredients: `${line}\nMilch` }).ingredients as Recipe['ingredients']).at(-1)!.name).toBe('Milch')
  })
})
