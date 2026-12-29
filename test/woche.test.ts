// Von der getippten Zeile zum Eintrag in der Woche
import { describe, expect, it } from 'vitest'
import { parseImport } from '../src/core/import.ts'
import { problemWith } from '../src/core/model.ts'
import { knownRecipe, moveDishes, nextFree, planDish, recipeRecord, weekDays, type PlanContext, type Stored } from '../src/core/plan.ts'
import { readDish } from '../src/core/dishes.ts'
import type { PlanEntry } from '../src/core/types.ts'

const LINK = 'https://cookidoo.de/recipes/recipe/de-DE/r403192', DAY = '2026-12-30'
const context = (recipes: Partial<Stored>[] = []): PlanContext => { let n = 0; return { recipes: recipes as Stored[], servings: 4, by: 'a', newId: () => `n${++n}` } }
const typed = (text: string, recipes: Partial<Stored>[] = [], taken: PlanEntry['course'][] = []) => planDish(readDish(text)!, DAY, taken, context(recipes))

describe('tippen und eintragen', () => {
  it('nur ein Name: ein Eintrag, kein Rezept', () => expect(typed('Tomatensuppe').records).toEqual([{ type: 'plan', id: 'n1', patch: { title: 'Tomatensuppe', date: DAY, course: 'main', by: 'a' } }]))
  it('ein Link legt das Rezept gleich mit an', () => {
    const { title, records } = typed(`${LINK}?utm_source=app`)
    expect(title).toBe('Cookidoo-Rezept')
    expect(records).toMatchObject([{ type: 'recipe', id: 'n1', patch: { title, source: 'cookidoo', url: LINK, ingredients: [] } }, { type: 'plan', patch: { title, recipeId: 'n1', servings: 4 } }])
  })
  it('Bekanntes wird wiedererkannt, über Link oder Namen', () => {
    const book = [{ id: 'l', title: 'Linsen-Lasagne', url: LINK }, { id: 'p', title: 'Pizza' }]
    expect(typed(LINK, book).records).toMatchObject([{ type: 'plan', patch: { title: 'Linsen-Lasagne', recipeId: 'l' } }])
    expect(typed('pizza', book).records).toMatchObject([{ type: 'plan', patch: { title: 'pizza', recipeId: 'p' } }])
    expect(typed('Pizza https://example.org/pizza', book).records).toMatchObject([{ type: 'recipe', id: 'p', patch: { url: 'https://example.org/pizza' } }, { type: 'plan', patch: { recipeId: 'p' } }])
    expect(knownRecipe({ title: 'Linsen-Lasagne', url: 'https://example.org/andere' }, book as Stored[])).toBeUndefined()
  })
  it('zweites Gericht am Tag bekommt einen Gang, genannter Gang gilt', () => {
    expect(typed('Feldsalat', [], ['main']).records[0]!.patch).toMatchObject({ course: 'starter' })
    expect(typed('Nachspeise: Obst').records[0]!.patch).toMatchObject({ title: 'Obst', course: 'dessert' })
  })
  it('eine Idee hat keinen Tag und keinen geratenen Gang', () => expect(planDish({ title: 'Tiramisu' }, null, [], context()).records[0]!.patch).toEqual({ title: 'Tiramisu', date: null, by: 'a' }))
  it('was die App schreibt, nimmt der Server an', () => {
    const r = parseImport('Rezept: Dal\nPortionen: 4\nZutaten:\nMilch oder Sahne?\n250 g Linsen\nZubereitung:\n1. Kochen.', { today: DAY })
    if (r.kind !== 'recipes') throw new Error(r.kind)
    expect(problemWith([recipeRecord({ ...r.recipes[0]!, id: 'x' }, 'r1', 'a')])).toBeUndefined()
    for (const text of ['Reste', LINK, 'Vorspeise: Suppe']) expect(problemWith(typed(text).records)).toBeUndefined()
  })
})

describe('Tage', () => {
  it('Woche beginnt heute oder montags', () => {
    expect(weekDays('2026-12-29', 0, 'heute')[0]).toBe('2026-12-29')
    expect([weekDays('2026-12-29', 0, 'montag')[0], weekDays('2026-12-29', 1, 'montag')[0]]).toEqual(['2026-12-28', '2027-01-04'])
  })
  it('die Eingabetaste springt zum nächsten freien Tag, nie in die Vergangenheit', () => {
    const plan: PlanEntry[] = [{ id: '1', date: '2026-12-30', title: 'x' }], days = weekDays('2026-12-29', 0, 'montag')
    expect(nextFree(days, '2026-12-29', plan, '2026-12-29')).toBe('2026-12-31')
    expect(nextFree(days, '2026-12-28', plan, '2026-12-29')).toBe('2026-12-29')
    expect(nextFree(days, '2027-01-03', plan, '2026-12-29')).toBeUndefined()
  })
  it('verschieben tauscht nur den gleichen Gang', () => {
    const plan: PlanEntry[] = [{ id: 'a', date: '2026-12-29', title: 'A' }, { id: 'b', date: DAY, title: 'B', course: 'main' }, { id: 'c', date: DAY, title: 'C', course: 'dessert' }]
    expect(moveDishes(['a'], DAY, plan)).toEqual([{ type: 'plan', id: 'a', patch: { date: DAY } }, { type: 'plan', id: 'b', patch: { date: '2026-12-29' } }])
    expect(moveDishes(['a'], '2027-01-01', plan)).toHaveLength(1)
    expect(moveDishes(['a'], '2026-12-29', plan)).toEqual([])
  })
})
