// Gerichte nur mit Namen oder Link, Ernährung, mehrere Listen, Einstellungen, erlaubte Daten
import { describe, expect, it } from 'vitest'
import { browse, parseDishes, readDish, suggest } from '../src/core/dishes.ts'
import { unsuitable } from '../src/core/diet.ts'
import { buildDemand, sourcesFromPlan } from '../src/core/demand.ts'
import { parseImport, type ImportOptions } from '../src/core/import.ts'
import { splitByList } from '../src/core/lists.ts'
import { isWebLink, problemWith } from '../src/core/model.ts'
import { nameKey } from '../src/core/names.ts'
import { HOUSEHOLD_SETTINGS, withDefaults } from '../src/core/settings.ts'
import type { PlanEntry, Recipe } from '../src/core/types.ts'
import { catalog, entry, recipe } from './helpers.ts'

const read = (text: string, more: Partial<ImportOptions> = {}) => parseImport(text, { today: '2026-12-29', ...more })
const names = (text: string, more: Partial<ImportOptions> = {}) => { const r = read(text, more); return r.kind === 'dishes' ? r.dishes.map((d) => d.title + (d.url ? ' +Link' : '')) : r.kind }
const LINK = 'https://cookidoo.de/recipes/recipe/de-DE/r403192'

describe('Gericht nur mit Name oder Link', () => {
  it('"Rezept: Tomatensuppe" ist ein Gericht, keine Einkaufszutat', () => {
    for (const from of [undefined, 'week', 'recipes', 'shopping', 'pantry'] as const) expect(names('Rezept: Tomatensuppe', from && { from })).toEqual(['Tomatensuppe'])
    expect(names('Gericht: Kartoffelgratin\nRezept: Pizza')).toEqual(['Kartoffelgratin', 'Pizza'])
  })
  it('auf der Wochenseite sind Namen Gerichte, im Einkauf Artikel', () => {
    expect(names('Raclette\nPizza Margherita', { from: 'week' })).toEqual(['Raclette', 'Pizza Margherita'])
    expect(names('Milch\nBrot', { from: 'shopping' })).toBe('list')
    expect(names('Milch\nBrot')).toBe('list')
    expect(names('500 g Mehl\nMilch', { from: 'week' })).toBe('list')
  })
  it('ohne Zusammenhang nur, wenn alles nach Gericht klingt', () => {
    expect(names('Tomatensuppe')).toEqual(['Tomatensuppe'])
    expect(names('Linsen-Dal\nKürbis-Risotto')).toEqual(['Linsen-Dal', 'Kürbis-Risotto'])
    expect(names('Tomatensuppe\nMilch')).toBe('list')
    expect(names('2 Dosen Tomatensuppe')).toBe('list')
  })
  it('der Nutzer kann die Art selbst wählen', () => { expect(names('Milch\nBrot', { as: 'dishes' })).toEqual(['Milch', 'Brot']); expect(names('Tomatensuppe', { as: 'list' })).toBe('list') })
  it('Rezept mit Angaben, aber ohne Zutaten, bleibt ein Rezept', () => {
    const r = read(`Rezept: Tomatensuppe\nPortionen: 2\nLink: ${LINK}`)
    expect(r.kind === 'recipes' && [r.recipes[0]!.title, r.recipes[0]!.servings, r.recipes[0]!.url, r.recipes[0]!.ingredients]).toEqual(['Tomatensuppe', 2, LINK, []])
  })
  it('mehrere Links mit Namen, in einer oder zwei Zeilen', () => {
    expect(names(`Lasagne ${LINK}\nCurry https://cookidoo.de/recipes/recipe/de-DE/r2`)).toEqual(['Lasagne +Link', 'Curry +Link'])
    expect(parseDishes(`Lasagne\n${LINK}\nPizza`)).toEqual([{ title: 'Lasagne', url: LINK }, { title: 'Pizza' }])
    expect(readDish(`- [Lasagne](${LINK})`)).toEqual({ title: 'Lasagne', url: LINK })
    expect(readDish('Nachspeise: Tiramisu')).toEqual({ title: 'Tiramisu', course: 'dessert' })
  })
  it('Woche nur mit Namen', () => { const r = read('Mo: Tomatensuppe\nDi: Reste\nMi: Pizza'); expect(r.kind === 'week' && r.days.map((d) => d.title)).toEqual(['Tomatensuppe', 'Reste', 'Pizza']) })
  it('schlägt beim Tippen vor, was schon einmal geplant war', () => {
    const plan: PlanEntry[] = [{ id: '1', date: '2026-12-01', title: 'Tomatensuppe' }, { id: '2', date: '2026-12-10', title: 'Tomatensuppe' }, { id: '3', date: '2026-12-11', title: 'Tomatenreis' }, { id: '4', date: null, title: 'Idee' }]
    const recipes = [{ id: 'r', title: 'Kartoffel-Tomaten-Gratin', source: 'own', ingredients: [] }, { id: 'n', title: 'Tomatenquark', source: 'own', ingredients: [], blocked: true }] as (Recipe & { id: string })[]
    expect(suggest('toma', recipes, plan).map((s) => s.title)).toEqual(['Tomatensuppe', 'Tomatenreis', 'Kartoffel-Tomaten-Gratin'])
  })
  it('ein Gericht vom Einkauf ausnehmen', () => {
    const book = new Map([recipe('Dal', 4, 'Linsen | 250 g')].map((r) => [r.id!, r]))
    const e = entry('a', '2026-12-30', 'Dal')
    const count = (x: PlanEntry) => buildDemand({ sources: sourcesFromPlan([x], book, '2026-12-29', '2027-01-04'), catalog }).length
    expect([count(e), count({ ...e, shop: false })]).toEqual([1, 0])
  })
})

describe('Rezepte durchsehen', () => {
  const r = (id: string, more: object = {}) => ({ id, title: id, source: 'own' as const, ingredients: [], ...more })
  const all = [r('Curry', { lastCooked: '2026-12-01' }), r('Dal', { minutes: 30, favorite: true }), r('Auflauf', { lastCooked: '2026-10-01', ingredients: [{ name: 'Möhren' }] }), r('Bowl', { minutes: 40, tags: ['schnell'] })]
  const plan = [{ id: '1', date: '2026-12-20', title: 'Auflauf', recipeId: 'Auflauf' }, { id: '2', date: '2026-12-31', title: 'Dal', recipeId: 'Dal' }]
  const ids = (o?: Parameters<typeof browse>[3]) => browse(all, plan, '2026-12-29', o).map((x) => x.id)
  it('lange nicht gegessen zuerst, Geplantes in der Zukunft zählt nicht', () => expect(ids()).toEqual(['Bowl', 'Dal', 'Curry', 'Auflauf']))
  it('A bis Z', () => expect(ids({ byName: true })).toEqual(['Auflauf', 'Bowl', 'Curry', 'Dal']))
  it('sucht auch in Zutaten, Umlaute sind egal', () => expect([ids({ query: 'mohren' }), ids({ query: 'auf möh' }), ids({ query: 'x' })]).toEqual([['Auflauf'], ['Auflauf'], []]))
  it('Favoriten und Schnelles', () => expect([ids({ shelf: 'favorites' }), ids({ shelf: 'quick' })]).toEqual([['Dal'], ['Bowl', 'Dal']]))
})

describe('Ernährung', () => {
  it('erkennt Fleisch und Fisch, ohne Harmloses zu melden', () => {
    const bad = ['Hackfleisch, gemischt', 'Speck', 'Lachsfilet', 'Hähnchenbrust', 'Rinderbrühe', 'Gelatine', 'Fischsauce', 'Entenbrust', 'Lammkeule', 'Chorizo', 'Rindfleisch', 'Mett']
    const fine = ['gehackte Tomaten', 'Polenta', 'Fleischtomaten', 'veganes Hack', 'Räuchertofu', 'Parmesanrinde', 'Flammkuchenteig', 'Frischkäse', 'Kidneybohnen', 'Sojahack', 'Gemüsebrühe', 'Wildkräuter', 'Haferflocken', 'Speckle-Bohnen', 'Eier', 'Butter', 'Gansblümchen']
    expect(unsuitable(bad, 'vegetarisch')).toEqual(bad)
    expect(unsuitable(fine, 'vegetarisch')).toEqual([])
    expect(unsuitable([...bad, ...fine], 'alles')).toEqual([])
    expect(unsuitable(['Eier', 'Butter', 'Kokosmilch', 'Hafermilch', 'Schmand', 'Reis', 'Butternut-Kürbis'], 'vegan')).toEqual(['Eier', 'Butter', 'Schmand'])
  })
})

describe('mehrere Listen', () => {
  it('Artikel mit fester Liste gehen dorthin, Unbekanntes auf die gewählte', () => {
    const items = ['Zahnpasta', 'Milch', 'Schrauben'].map((itemId) => ({ itemId }))
    const assign = { [nameKey('Zahnpasta')]: 'drogerie', [nameKey('Schrauben')]: 'geloescht' }
    expect(splitByList(items, 'zuhause', assign, ['zuhause', 'drogerie'])).toEqual([{ listUuid: 'drogerie', items: [{ itemId: 'Zahnpasta' }] }, { listUuid: 'zuhause', items: [{ itemId: 'Milch' }, { itemId: 'Schrauben' }] }])
  })
})

describe('Einstellungen und erlaubte Daten', () => {
  it('Unbrauchbares fällt auf den Startwert zurück', () => expect(withDefaults(HOUSEHOLD_SETTINGS, { servings: -3, diet: 'vegetarisch', staples: 'Salz' })).toMatchObject({ servings: 4, diet: 'vegetarisch', pantry: true }))
  const plan = (patch: Record<string, unknown> | null, type = 'plan', id = 'a1') => problemWith([{ type, id, patch }])
  it('lässt durch, was die App schreibt', () => {
    expect([plan({ title: 'Tomatensuppe', date: '2026-12-30' }), plan({ date: null }), plan(null), plan({ diet: 'vegan', assign: { milch: 'liste-1' } }, 'setting', 'app')]).toEqual([undefined, undefined, undefined, undefined])
    expect(plan({ title: 'Dal', source: 'web', url: 'https://example.org', ingredients: [{ name: 'Linsen', amount: { value: 250, unit: 'g', dimension: 'mass' }, raw: 'x' }] }, 'recipe')).toBeUndefined()
  })
  it('weist Fremdes, Riesiges und gefährliche Links ab', () => {
    expect(plan({ title: 'x' }, 'sent')).toBe('Bereich')
    expect(plan({ title: 'x' }, '__proto__')).toBe('Bereich')
    expect(plan({ title: 'x' }, 'plan', '../x')).toBe('Kennung')
    expect(plan({ constructor: 1 })).toBe('plan.constructor')
    expect(plan(JSON.parse('{"__proto__":{"a":1}}') as Record<string, unknown>)).toBe('plan.__proto__')
    expect(plan({ title: 'x'.repeat(121) })).toBe('plan.title')
    expect(plan({ date: '2026-13-40' })).toBe('plan.date')
    expect(plan({ url: 'javascript:alert(1)' }, 'recipe')).toBe('recipe.url')
    expect(plan({ imageUrl: 'http://192.168.1.1/x.png' }, 'recipe')).toBe('recipe.imageUrl')
    expect(problemWith(Array.from({ length: 501 }, () => ({ type: 'plan', id: 'a', patch: null })))).toBe('Umfang')
    expect([isWebLink('data:text/html,x'), isWebLink('https://a.example')]).toEqual([false, true])
  })
})
