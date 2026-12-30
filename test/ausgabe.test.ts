import { describe, expect, it } from 'vitest'
import { prompts } from '../src/core/ai.ts'
import { exportLists, exportRecipe, exportWeek, type ExportList } from '../src/core/export.ts'
import { parseImport } from '../src/core/import.ts'
import { answer, consumption, expiring, expiryText, missing, restock, shelves, stockUp, type ListBook } from '../src/core/pantry.ts'
import { bundle, withDirect, type Area, type HistoryRow } from '../src/core/bundles.ts'
import { guessCourse } from '../src/core/course.ts'
import { comingSoon, fromStore, inSeason, seasonal } from '../src/core/season.ts'
import { onePack, showStock, step } from '../src/core/stock.ts'
import { fillEmptyDays } from '../src/core/suggest.ts'
import type { Amount, PantryItem } from '../src/core/types.ts'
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
  const sent = (itemId: string, amount?: Amount) => ({ itemId, spec: '', parts: amount ? [{ variant: '', amounts: [amount] }] : [], notes: [], dishes: [] })
  const book = (more: Partial<ListBook> = {}): ListBook => ({ sendId: 's1', written: [sent('Milch', { value: 1200, unit: 'ml', dimension: 'volume' }), sent('Reis', { value: 300, unit: 'g', dimension: 'mass' }), sent('Seife'), sent('Eier')], open: [{ itemId: 'Eier', specification: '' }], ...more })
  const stock: PantryItem[] = [{ id: 'm', name: 'Milch', state: 'low', amount: { value: 500, unit: 'ml', dimension: 'volume' } }, { id: 'e', name: 'Eier', state: 'have' }]
  it('gekauft ist, was wir gesendet haben und nicht mehr offen ist, in ganzen Packungen', () => {
    expect(restock([book()], stock, {}, catalog).map((b) => [b.name, formatAmount(b.amount), b.item?.id])).toEqual([['Milch', '2 l', 'm'], ['Reis', '1 kg', undefined], ['Seife', '1', undefined]])
  })
  it('einmal beantwortet, nicht noch einmal gefragt. Erst nach der nächsten Übergabe wieder', () => {
    const done = { Milch: 's1', Reis: 's1', Seife: 's1' }
    expect(restock([book()], stock, done, catalog)).toEqual([])
    expect(restock([book({ sendId: undefined })], stock, done, catalog)).toEqual([]) // ein Artikel zog auf eine andere Liste um
    expect(restock([book({ sendId: 's2', written: [sent('Milch')] })], stock, done, catalog).map((b) => b.name)).toEqual(['Milch'])
  })
  it('die Antwort gilt je Artikel, auch für Listen, die dieses Handy nicht kennt', () => {
    const shown = restock([book({ written: [sent('Milch')], open: [] })], stock, {}, catalog)
    expect(answer({ Seife: 's9', Uralt: 's0' }, shown, [sent('Milch'), sent('Seife')])).toEqual({ Milch: 's1', Uralt: null }) // Seife steht auf einer anderen Liste und bleibt beantwortet
  })
  it('dazulegen: addiert, rechnet um, legt neu an', () => {
    const g = (value: number): Amount => ({ value, unit: 'g', dimension: 'mass' })
    expect(stockUp(stock[0], 'Milch', { value: 1000, unit: 'ml', dimension: 'volume' })).toMatchObject({ amount: { value: 1500 }, state: 'have' })
    expect(stockUp({ id: 'k', name: 'Kartoffeln', state: 'have', amount: g(500) }, 'Kartoffeln', { value: 5, unit: '', dimension: 'count' }).amount).toEqual(g(1000))
    expect(stockUp(undefined, 'Reis', g(1000))).toEqual({ name: 'Reis', amount: g(1000), state: 'have' })
  })
  it('was immer da ist, braucht keinen Vorrat', () => expect(restock([book()], [{ ...stock[0]!, always: true }], {}, catalog).map((b) => b.name)).toEqual(['Reis', 'Seife']))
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
  it('Kürbis und Rotkohl enden, wenn das Lager leer ist', () => { for (const [name, month] of [['Kürbis', 1], ['Rotkohl', 4]] as const) expect([...inSeason(month), ...fromStore(month)].map((s) => s.name)).not.toContain(name) })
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
  it('direkt in Bring! Geändertes steht dabei, was von uns kam nicht doppelt', () => {
    const min = 60_000, T = 1_000_000_000, own = [{ ...row(9, 0, 'Kim', 'bring', ['Eier', 'Milch']), at: T }, { ...row(8, 0, 'Kim', 'bring', ['Brot']), at: T - 60 * min, undone: true }]
    const got = withDirect(own, [
      { type: 'added', by: 'Kim', at: T + min, items: ['Milch', 'Eier', 'Salz'] }, // Salz kam dazu, der Rest ist unsere Übergabe
      { type: 'removed', by: 'Alex', at: T + 90 * min, items: ['Milch'] },
      { type: 'removed', by: 'Kim', at: T - 20 * min, items: ['Brot'] }, // das war unser „Zurück“
    ])
    expect(got.map((r) => [r.by, r.area, r.label, r.items])).toEqual([['Alex', 'direct', 'abgehakt', ['Milch']], ['Kim', 'direct', 'dazugeschrieben', ['Salz']], ['Kim', 'bring', own[0]!.label, ['Eier', 'Milch']], ['Kim', 'bring', own[1]!.label, ['Brot']]])
    expect(bundle(got)).toHaveLength(4)
  })
  it('ein Rutsch ist ein Eintrag mit allen Dingen', () => expect(bundle([row(5, 1, 'Kim', 'bring', ['Eier']), row(4, 2, 'Kim', 'bring', ['Milch', 'Eier']), row(3, 3, 'Alex', 'bring', ['Brot']), row(2, 60, 'Alex', 'bring', ['Salz']), row(1, 61, 'Alex', 'plan', ['Dal'])]).map((b) => [b.by, b.items, b.rows.length])).toEqual([['Kim', ['Eier', 'Milch'], 2], ['Alex', ['Brot'], 1], ['Alex', ['Salz'], 1], ['Alex', ['Dal'], 1]]))
})
