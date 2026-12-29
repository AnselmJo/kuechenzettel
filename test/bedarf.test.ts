import { describe, expect, it } from 'vitest'
import { bookSent, buildDemand, sourcesFromPlan, type Need } from '../src/core/demand.ts'
import { reconcile } from '../src/core/reconcile.ts'
import { buildSpec } from '../src/core/spec.ts'
import { formatAmount, makeAmount, sumAmounts } from '../src/core/units.ts'
import type { PantryItem, PlanEntry, Recipe } from '../src/core/types.ts'
import { catalog, entry, recipe } from './helpers.ts'

const recipes = new Map<string, Recipe>([
  recipe('Lasagne', 4, 'Sahne | 200 ml\nHackfleisch, gemischt | 500 g\nZwiebeln | 2\nstückige Tomaten (400 g) | 1 Dose\nSalz | 1 TL\nParmesan | 100 g'),
  recipe('Curry', 2, 'Sahne | 200 g\nHähnchenbrustfilet | 400 g\nrote Zwiebeln | 1\nKokosmilch | 1 Dose\nCurrypaste | 2 EL'),
  recipe('Salat', 4, 'Kopfsalat | 1\nZwiebel (ca. 60 g), halbiert | 1\nOlivenöl | 3 EL'),
].map((r) => [r.id!, r]))

const run = (entries: PlanEntry[], more: Partial<Parameters<typeof buildDemand>[0]> = {}) =>
  buildDemand({ sources: sourcesFromPlan(entries, recipes, '2026-12-28', '2027-01-03'), catalog, staples: ['Salz', 'Pfeffer', 'Olivenöl'], ...more })
const spec = (needs: Need[], name: string) => {
  const r = reconcile({ needs: needs.map((n) => ({ ...n, checked: n.name === name })), purchase: [], newId: () => 'u' })
  return r.changes[0]?.spec
}
const week = [entry('a', '2026-12-28', 'Lasagne'), entry('b', '2026-12-29', 'Curry')]

describe('Mengen', () => {
  const show = (...a: [number, string][]) => sumAmounts(a.map(([v, u]) => makeAmount(v, u)!)).map(formatAmount).join(' + ')
  it('addiert und rechnet um', () => {
    expect(show([500, 'g'], [1, 'kg'])).toBe('1½ kg')
    expect(show([200, 'ml'], [3, 'dl'])).toBe('500 ml')
    expect(show([1, 'TL'], [1, 'EL'])).toBe('4 TL')
    expect(show([2, 'EL'], [100, 'ml'])).toBe('130 ml')
    expect(show([1, 'Dose'], [2, 'Dosen'], [200, 'g'])).toBe('200 g + 3 Dosen')
    expect(show([1 / 3, ''], [2 / 3, ''])).toBe('1')
  })
})

describe('Bedarf aus dem Wochenplan', () => {
  it('fasst gleiche Zutaten zusammen, auch Gramm und Milliliter bei Flüssigem', () => {
    const needs = run(week)
    expect(needs.filter((n) => n.name === 'Sahne')).toHaveLength(1)
    expect(spec(needs, 'Sahne')).toBe('400 ml · Lasagne, Curry')
    expect(needs.find((n) => n.name === 'Sahne')!.itemId).toBe('Rahm')
  })
  it('hält rote und normale Zwiebeln auseinander, aber auf einer Kachel', () => expect(spec(run(week), 'Zwiebeln')).toBe('2 + 1 rot · Lasagne, Curry'))
  it('nutzt Bring!-Artikel mit Symbol', () => {
    const items = run(week).map((n) => n.itemId)
    expect(items).toEqual(expect.arrayContaining(['Pouletbrüstli', 'Pelati', 'Kokosmilch', 'Hackfleisch', 'Parmesan']))
  })
  it('rechnet Portionen um', () => expect(spec(run([entry('b', '2026-12-29', 'Curry', 4)]), 'Hähnchenbrust')).toBe('800 g · Curry'))
  it('lässt Grundzutaten weg, zeigt sie aber zum Anhaken', () => expect(run(week).find((n) => n.name === 'Salz')).toMatchObject({ state: 'staple', checked: false }))
  it('beachtet den Zeitraum und überspringt Gekochtes', () => {
    expect(run([entry('x', '2027-01-10', 'Lasagne')])).toEqual([])
    expect(run([{ ...entry('a', '2026-12-28', 'Lasagne'), cooked: true }])).toEqual([])
  })
})

describe('Vorräte', () => {
  it('zieht vorhandene Mengen ab', () => {
    const needs = run(week, { pantry: [{ id: '1', name: 'Hackfleisch', state: 'have', amount: makeAmount(200, 'g')! }] })
    expect(spec(needs, 'Hackfleisch')).toBe('300 g · gemischt · Lasagne')
    expect(needs.find((n) => n.name === 'Hackfleisch')!.hint).toBe('200 g schon da')
  })
  it('wählt ab, was reicht oder ohne Menge als vorhanden gilt', () => {
    const needs = run(week, { pantry: [{ id: '1', name: 'Parmesan', state: 'have', amount: makeAmount(250, 'g')! }, { id: '2', name: 'Kokosmilch', state: 'have' }, { id: '3', name: 'Zwiebel', state: 'out' }] })
    expect(needs.find((n) => n.name === 'Parmesan')).toMatchObject({ state: 'pantry', checked: false })
    expect(needs.find((n) => n.name === 'Kokosmilch')).toMatchObject({ state: 'pantry', checked: false, hint: 'Laut Vorrat da' })
    expect(needs.find((n) => n.name === 'Zwiebeln')).toMatchObject({ checked: true })
  })
  it('vergleicht Stück mit Kilo, Dose mit Gramm und lässt Löffel durchgehen', () => {
    const stock: PantryItem[] = [{ id: '1', name: 'Äpfel', state: 'have', amount: makeAmount(1, 'kg')! }, { id: '2', name: 'Tomatenmark', state: 'have', amount: makeAmount(1, 'Tube')! }, { id: '3', name: 'Currypulver', state: 'have', amount: makeAmount(1, 'Pck.')! }, { id: '4', name: 'Kartoffeln', state: 'low', amount: makeAmount(500, 'g')! }]
    const book = new Map([['x', recipe('Test', 4, 'Äpfel | 5\nTomatenmark | 100 g\nCurrypulver | 2 TL\nKartoffeln | 8')]])
    const needs = buildDemand({ sources: sourcesFromPlan([{ id: 'e', date: '2026-12-30', title: 'Test', recipeId: 'x', servings: 4 }], book, '2026-12-29', '2027-01-04'), catalog, pantry: stock })
    expect(needs.map((n) => [n.name, n.checked, n.total.flatMap((t) => t.amounts).map(formatAmount).join()])).toEqual([['Kartoffeln', true, '3'], ['Äpfel', false, ''], ['Currypulver', false, ''], ['Tomatenmark', false, '']])
  })
  it('wer Abgewähltes anhakt, bekommt die volle Menge', () => expect(spec(run(week, { pantry: [{ id: '1', name: 'Parmesan', state: 'have', amount: makeAmount(250, 'g')! }] }), 'Parmesan')).toBe('100 g · Lasagne'))
})

describe('Untertitel', () => {
  it('Gerichte stehen hinten und fallen weg, wenn es zu lang wird', () => {
    const parts = [{ amount: makeAmount(400, 'ml')! }]
    expect(buildSpec(parts, ['laktosefrei'], ['Lasagne', 'Curry'])).toBe('400 ml · laktosefrei · Lasagne, Curry')
    expect(buildSpec(parts, ['laktosefrei'], ['Kürbis-Lasagne mit Salbei', 'Thailändisches rotes Curry', 'Suppe'])).toBe('400 ml · laktosefrei')
    expect(buildSpec([], [], [])).toBe('')
  })
})

describe('nur Neues nachschicken', () => {
  const first = run(week)
  const sent = bookSent([], first.filter((n) => n.checked))
  const board = reconcile({ needs: first, purchase: [], newId: (() => { let i = 0; return () => `u${i++}` })() })
  const purchase = board.changes.map((c) => ({ uuid: c.uuid!, itemId: c.itemId, specification: c.spec }))
  const at = (item: string, r: ReturnType<typeof reconcile>) => r.changes.find((c) => c.itemId === item)

  it('zweimal senden ändert nichts', () => {
    const again = run(week, { sent })
    expect(again.filter((n) => n.checked)).toEqual([])
    expect(reconcile({ needs: again, purchase, written: board.written }).changes).toEqual([])
  })
  it('neues Gericht: vorhandene Kachel wird erhöht, Neues kommt dazu', () => {
    const more = run([...week, entry('c', '2026-12-30', 'Salat')], { sent })
    const r = reconcile({ needs: more, purchase, written: board.written })
    expect(r.changes).toHaveLength(2)
    expect(at('Zwiebeln', r)).toMatchObject({ spec: '3 + 1 rot · Lasagne, Curry, Salat', operation: 'TO_PURCHASE' })
    expect(r.changes.some((c) => c.itemId === 'Kopfsalat')).toBe(true)
  })
  it('schon Gekauftes: nur die Differenz', () => {
    const r = reconcile({ needs: run([...week, entry('c', '2026-12-30', 'Salat')], { sent }), purchase: purchase.filter((p) => p.itemId !== 'Zwiebeln'), written: board.written, newId: () => 'neu' })
    expect(at('Zwiebeln', r)).toMatchObject({ spec: '1 · Lasagne, Curry, Salat', uuid: 'neu' })
  })
  it('Tag verschoben: nichts zu tun', () => expect(run([{ ...week[0]!, date: '2027-01-02' }, week[1]!], { sent }).filter((n) => n.checked)).toEqual([]))
  it('Gericht gestrichen: Kachel wird kleiner oder verschwindet', () => {
    const less = run([week[0]!], { sent, removed: ['b'] })
    const r = reconcile({ needs: less, purchase, written: board.written })
    expect(at('Rahm', r)).toMatchObject({ spec: '200 ml · Lasagne', operation: 'TO_PURCHASE' })
    expect(at('Pouletbrüstli', r)).toMatchObject({ operation: 'REMOVE' })
    expect(at('Hackfleisch', r)).toBeUndefined()
  })
  it('gestrichen, aber schon gekauft: Liste bleibt in Ruhe', () => expect(at('Pouletbrüstli', reconcile({ needs: run([week[0]!], { sent, removed: ['b'] }), purchase: [], written: board.written }))).toBeUndefined())
  it('Gericht getauscht: Übriges wird angerechnet', () => {
    const swapped = run([week[0]!, entry('neu', '2026-12-29', 'Curry')], { sent, removed: ['b'] })
    expect(swapped.filter((n) => n.checked)).toEqual([])
  })
  it('andere Tage bleiben unberührt', () => {
    const only = buildDemand({ sources: sourcesFromPlan(week, recipes, '2026-12-28', '2026-12-28'), catalog, sent, staples: ['Salz'] })
    expect(only.filter((n) => n.state !== 'staple').every((n) => n.state === 'sent')).toBe(true)
    expect(only.filter((n) => n.checked)).toEqual([])
  })
})

describe('fremde Einträge auf der Liste', () => {
  it('Text anderer bleibt stehen', () => {
    const r = reconcile({ needs: run(week), purchase: [{ uuid: 'x', itemId: 'Rahm', specification: 'zum Schlagen' }, { uuid: 'y', itemId: 'Parmesan', specification: '' }] })
    expect(r.changes.find((c) => c.itemId === 'Rahm')).toMatchObject({ uuid: 'x', spec: 'zum Schlagen + 400 ml' })
    expect(r.changes.find((c) => c.itemId === 'Parmesan')).toMatchObject({ uuid: 'y', spec: '100 g · Lasagne' })
  })
  it('erkennt Karotten und Möhren als dasselbe', () => {
    const sources = [{ id: 's', ingredients: [{ name: 'Möhren', amount: makeAmount(200, 'g')! }] }]
    expect(reconcile({ needs: buildDemand({ sources, catalog }), purchase: [{ uuid: 'k', itemId: 'Karotten', specification: '' }] }).changes).toEqual([{ itemId: 'Karotten', uuid: 'k', spec: '200 g', operation: 'TO_PURCHASE' }])
  })
  it('von Hand geändert: nichts überschreiben, nur ergänzen', () => {
    const first = run([week[0]!]), sent = bookSent([], first.filter((n) => n.checked)), one = reconcile({ needs: first, purchase: [] })
    const edited = one.changes.map((c) => ({ uuid: c.uuid!, itemId: c.itemId, specification: c.itemId === 'Rahm' ? 'die von Weihenstephan' : c.spec }))
    const r = reconcile({ needs: run(week, { sent }), purchase: edited, written: one.written })
    expect(r.changes.find((c) => c.itemId === 'Rahm')!.spec).toBe('die von Weihenstephan + 200 ml')
  })
})

describe('Buchhaltung', () => {
  it('was immer da ist, wird auch dann nicht gekauft, wenn es schon einmal gesendet war', () => {
    const sent = bookSent([], run([week[0]!]).filter((n) => n.name === 'Parmesan')), always: PantryItem[] = [{ id: '1', name: 'Parmesan', state: 'out', always: true }]
    expect(run([{ ...week[0]!, servings: 8 }], { sent, pantry: always }).find((n) => n.name === 'Parmesan')).toMatchObject({ checked: false, hint: 'Immer da' })
  })
  it('Eingetipptes wird nicht gebucht', () => {
    const typed = buildDemand({ sources: [{ id: 'import:1', ingredients: [{ name: 'Seife' }] }], catalog })
    expect([typed[0]!.checked, bookSent([], typed)]).toEqual([true, []])
  })
})
