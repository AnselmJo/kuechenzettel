import { describe, expect, it } from 'vitest'
import { prompts } from '../src/core/ai.ts'
import { exportLists, exportRecipe, exportWeek, type ExportList } from '../src/core/export.ts'
import { parseImport } from '../src/core/import.ts'
import { bought, consumption, expiring, expiryText, missing, shelves } from '../src/core/pantry.ts'
import { bundle, type Area, type HistoryRow } from '../src/core/bundles.ts'
import { guessCourse } from '../src/core/course.ts'
import { comingSoon, fromStore, inSeason, seasonal } from '../src/core/season.ts'
import { level, onePack, showStock, step } from '../src/core/stock.ts'
import { fillEmptyDays } from '../src/core/suggest.ts'
import type { PantryItem } from '../src/core/types.ts'
import { formatAmount, makeAmount } from '../src/core/units.ts'
import { catalog, recipe, text } from './helpers.ts'

const lists: ExportList[] = [{ name: 'Zuhause', items: [{ name: 'Sahne', spec: '400 ml · laktosefrei · Lasagne' }, { name: 'Brot', spec: '' }, { name: 'Zwiebeln', spec: '3' }] }]

describe('Ausgeben und wieder einlesen', () => {
  it.each(['text', 'markdown', 'csv'] as const)('%s', (format) => {
    const r = parseImport(exportLists(lists, format), { today: '2026-12-29' })
    if (r.kind !== 'list') throw new Error(r.kind)
    expect(r.lists.flatMap((l) => l.items).map(text)).toEqual(['Sahne | 400 ml | laktosefrei, Lasagne', 'Brot', 'Zwiebeln | 3'])
  })
  it('json', () => {
    const r = parseImport(exportLists(lists, 'json'), { today: '2026-12-29' })
    expect(r.kind === 'list' && r.lists[0]).toMatchObject({ target: 'Zuhause' })
    expect(r.kind === 'list' && r.lists[0]!.items.map(text)).toEqual(['Sahne | 400 ml | laktosefrei, Lasagne', 'Brot', 'Zwiebeln | 3'])
  })
  it('Rezept und Woche', () => {
    const dal = { ...recipe('Dal', 4, 'Rote Linsen | 250 g\nKokosmilch | 1 Dose'), steps: ['Kochen.'], minutes: 30, tags: ['vegan'] }
    const r = parseImport(exportRecipe(dal), { today: '2026-12-29' })
    expect(r).toMatchObject({ kind: 'recipes', recipes: [{ title: 'Dal', servings: 4, minutes: 30, tags: ['vegan'], steps: ['Kochen.'] }] })
    const days = [{ date: '2026-12-29', title: 'Dal', url: 'https://cookidoo.de/recipes/recipe/de-DE/r1' }, { date: '2026-12-30', title: 'Reste' }]
    expect(parseImport(exportWeek(days), { today: '2026-12-29' })).toEqual({ kind: 'week', days })
    const menu = [{ date: '2026-12-31', title: 'Kürbissuppe', course: 'starter' as const }, { date: '2026-12-31', title: 'Raclette' }, { date: '2027-01-01', title: 'Eis', course: 'dessert' as const }]
    expect(parseImport(exportWeek(menu), { today: '2026-12-29' })).toEqual({ kind: 'week', days: menu })
  })
  it('die Beispiele in den KI-Anweisungen passen zum eigenen Leser', () => {
    const list = parseImport(prompts.list.split('Beispiel:')[1]!.split('Fasse gleiche')[0]!, { today: '2026-12-29' })
    expect(list.kind === 'list' && list.lists.map((l) => [l.target, l.items.length])).toEqual([['Wocheneinkauf', 2], ['Drogerie', 1]])
    const rec = parseImport(prompts.recipe.split('So sieht ein Rezept aus:')[1]!.split('Hier ist')[0]!, { today: '2026-12-29' })
    expect(rec.kind === 'recipes' && rec.recipes[0]).toMatchObject({ servings: 4, minutes: 30, difficulty: 'einfach' })
  })
})

describe('jedes Export-Format lässt sich wieder einfügen', () => {
  const lists: ExportList[] = [{ name: 'Zuhause', items: [{ name: 'Sahne', spec: '400 ml · Lasagne' }, { name: 'Eier', spec: '6, Bio' }, { name: 'Brot', spec: '' }] }, { name: 'Drogerie', items: [{ name: 'Zahnpasta', spec: 'sensitiv' }] }]
  it.each(['text', 'markdown', 'csv', 'json'] as const)('%s', (format) => {
    const r = parseImport(exportLists(lists, format), { today: '2026-12-29' })
    expect(r.kind === 'list' && r.lists.map((l) => [l.target, ...l.items.map((i) => [i.name, i.amount && formatAmount(i.amount), i.note].filter(Boolean).join('|'))])).toEqual([['Zuhause', 'Sahne|400 ml|Lasagne', 'Eier|6|Bio', 'Brot'], ['Drogerie', 'Zahnpasta|sensitiv']])
  })
})

describe('Vorräte', () => {
  const items: PantryItem[] = [
    { id: '1', name: 'Mehl', state: 'have', amount: makeAmount(300, 'g')!, minimum: makeAmount(1, 'kg')! },
    { id: '2', name: 'Hefe', state: 'out' }, { id: '3', name: 'Reis', state: 'have', expires: '2027-01-02' }, { id: '4', name: 'Salz', state: 'have', always: true },
  ]
  it('fehlende Menge bis zum Mindestbestand', () => expect(missing(items).map((i) => [i.name, i.amount && formatAmount(i.amount)])).toEqual([['Mehl', '700 g'], ['Hefe', '1 Pck.']]))
  it('was immer da ist, fehlt nie', () => expect(missing([{ id: '1', name: 'Salz', state: 'out', always: true }, { id: '2', name: 'Mehl', state: 'low', always: true, amount: makeAmount(100, 'g')!, minimum: makeAmount(1000, 'g')! }])).toEqual([]))
  it('jeder Vorrat steht in genau einer Gruppe', () => {
    const got = shelves([...items, { id: '5', name: 'Quark', state: 'have', expires: '2026-12-30' }, { id: '6', name: 'Äpfel', state: 'have' }], '2026-12-29', 4)
    expect([got.soon, got.missing, got.rest].map((g) => g.map((p) => p.name))).toEqual([['Quark', 'Reis'], ['Hefe', 'Mehl'], ['Äpfel', 'Salz']])
  })
  it('Haltbarkeit in Worten', () => expect(['2027-01-01', '2026-12-30', '2026-12-29', '2026-12-28', '2026-12-20'].map((d) => expiryText(d, '2026-12-29'))).toEqual(['noch 3 Tage', 'noch 1 Tag', 'nur noch heute', 'seit gestern abgelaufen', 'seit 9 Tagen abgelaufen']))
  it('läuft bald ab', () => expect(expiring(items, '2026-12-29').map((p) => p.name)).toEqual(['Reis']))
  it('Verbrauch nach dem Kochen', () => expect(consumption(recipe('Pizza', 4, 'Mehl | 250 g\nSalz | 1 TL\nReis'), 1, items, catalog)).toEqual([
    { id: '1', name: 'Mehl', patch: { amount: { value: 50, unit: 'g', dimension: 'mass' }, state: 'low' } }, { id: '3', name: 'Reis', patch: { state: 'low' } },
  ]))
})

describe('Nach dem Einkauf und leere Tage', () => {
  it('gekauft ist, was wir gesendet haben und nicht mehr offen ist', () => {
    const row = (itemId: string) => ({ itemId, spec: '', parts: [], notes: [], dishes: [] })
    expect(bought([row('Milch'), row('Eier')], [{ itemId: 'Eier', specification: '' }]).map((w) => w.itemId)).toEqual(['Milch'])
  })
  it('füllt leere Tage: erst Ideen, dann lange nicht Gekochtes, nichts doppelt, Aussortiertes nie', () => {
    const r = (id: string, more = {}) => ({ id, title: id, source: 'own' as const, ingredients: [], ...more })
    const plan = [{ id: 'a', date: '2026-12-29', title: 'Pizza', recipeId: 'pizza' }, { id: 'i', date: null, title: 'Eintopf' }]
    const recipes = [r('pizza'), r('neulich', { lastCooked: '2026-12-20' }), r('lange', { lastCooked: '2026-10-01' }), r('nie-wieder', { blocked: true })]
    expect(fillEmptyDays(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'], plan, recipes)).toEqual([
      { date: '2026-12-30', title: 'Eintopf', ideaId: 'i' }, { date: '2026-12-31', title: 'lange', recipeId: 'lange' }, { date: '2027-01-01', title: 'neulich', recipeId: 'neulich' },
    ])
  })
})

describe('Saison', () => {
  const names = (m: number, kind?: 'veg' | 'fruit') => inSeason(m, kind).map((s) => s.name)
  it('Dezember: Wintergemüse frisch, Äpfel aus dem Lager, keine Erdbeeren', () => {
    expect(names(12)).toEqual(expect.arrayContaining(['Grünkohl', 'Rosenkohl', 'Feldsalat', 'Lauch']))
    expect(names(12)).not.toContain('Erdbeeren')
    expect(names(12, 'fruit')).toEqual([])
    expect(fromStore(12, 'fruit').map((s) => s.name)).toEqual(['Äpfel', 'Birnen'])
  })
  it('jeder Monat hat etwas, über den Jahreswechsel hinweg', () => { for (let m = 1; m <= 12; m++) expect(names(m).length).toBeGreaterThan(5); expect(comingSoon(3).map((s) => s.name)).toEqual(expect.arrayContaining(['Spargel', 'Rhabarber'])) })
  it('erkennt Zutaten, Dauerware zählt nicht als Saison', () => expect(seasonal([{ name: 'Möhre' }, { name: 'Tomaten' }, { name: 'Champignons' }], 8)).toEqual(['Möhren', 'Tomaten']))
})

describe('Vorräte in üblichen Einheiten', () => {
  const show = (name: string) => showStock({ name, amount: onePack(name) })
  it('jedes Produkt hat seine Einheit', () => expect(['Milch', 'Eier', 'Mehl', 'Spaghetti', 'Butter', 'Kokosmilch', 'Currypulver', 'Toilettenpapier', 'Zitronen'].map(show)).toEqual(['1 l', '10', '1 kg', '500 g', '200 g', '1 Dose', '1 Pck.', '10 Rollen', '1']))
  it('plus und minus gehen in sinnvollen Schritten bis null', () => {
    let item: PantryItem = { id: '1', name: 'Milch', state: 'have', amount: makeAmount(700, 'ml')!, minimum: makeAmount(1, 'l')! }
    const go = (d: 1 | -1) => { const { amount, state } = step(item, d); item = { ...item, state, ...(amount ? { amount } : {}) }; if (!amount) delete item.amount; return `${showStock(item)} ${state}` }
    expect([go(1), go(-1), go(-1), go(-1), go(1)]).toEqual(['1 l have', '500 ml low', '0 ml out', '0 ml out', '500 ml low'])
  })
  it('Ring zeigt den Füllstand', () => expect([level({ name: 'Reis', amount: makeAmount(500, 'g')! }), level({ name: 'Reis' }), level({ name: 'Milch', amount: makeAmount(3, 'l')!, minimum: makeAmount(2, 'l')! })]).toEqual([0.5, 0, 1]))
})

describe('Gänge', () => {
  it('Vorschlag beim Einplanen', () => expect([guessCourse('Lasagne'), guessCourse('Apfelkuchen', [], ['main']), guessCourse('Tomatensuppe', [], ['main']), guessCourse('Reis', [], ['main']), guessCourse('Tomatensuppe'), guessCourse('Pfannkuchen'), guessCourse('Vanilleeis mit Himbeeren'), guessCourse('Süßkartoffel-Curry')]).toEqual(['main', 'dessert', 'starter', 'side', 'main', 'main', 'main', 'main']))
  it('mehrere Gänge an einem Tag aus Text', () => {
    const r = parseImport('Freitag:\nVorspeise: Kürbissuppe\nHauptgericht: Lasagne\nNachspeise: Eis\nSamstag: Pizza', { today: '2026-12-29' })
    expect(r.kind === 'week' && r.days.map((d) => [d.date, d.title, d.course])).toEqual([['2027-01-01', 'Kürbissuppe', 'starter'], ['2027-01-01', 'Lasagne', 'main'], ['2027-01-01', 'Eis', 'dessert'], ['2027-01-02', 'Pizza', undefined]])
  })
})

describe('Verlauf gebündelt', () => {
  const row = (seq: number, minutesAgo: number, by: string, area: Area, items: string[]): HistoryRow => ({ seq, at: 1e9 - minutesAgo * 60_000, by, label: items.join(), area, items, undone: false, canUndo: true })
  it('ein Rutsch ist ein Eintrag mit allen Dingen', () => expect(bundle([row(5, 1, 'Kim', 'bring', ['Eier']), row(4, 2, 'Kim', 'bring', ['Milch', 'Eier']), row(3, 3, 'Alex', 'bring', ['Brot']), row(2, 60, 'Alex', 'bring', ['Salz']), row(1, 61, 'Alex', 'plan', ['Dal'])]).map((b) => [b.by, b.items, b.rows.length])).toEqual([['Kim', ['Eier', 'Milch'], 2], ['Alex', ['Brot'], 1], ['Alex', ['Salz'], 1], ['Alex', ['Dal'], 1]]))
})
