// Vorschläge für die Woche und was eine Webseite über sich sagt.
import { describe, expect, it } from 'vitest'
import { ideas } from '../src/core/ideas.ts'
import { linkPatch, linkTitle } from '../src/core/plan.ts'
import { pageFromHtml } from '../src/core/schema-org.ts'
import type { PlanEntry, Recipe } from '../src/core/types.ts'
import { recipe } from './helpers.ts'

const r = (title: string, lines = '1 Zwiebel', more = {}) => ({ ...recipe(title, 4, lines), id: title, ...more })
const base = { recipes: [] as ReturnType<typeof r>[], plan: [] as PlanEntry[], today: '2026-12-30', diet: 'vegetarisch' as const, month: 12 }
const titles = (more: Partial<Parameters<typeof ideas>[0]> = {}) => ideas({ ...base, ...more }).map((i) => i.title)

describe('Vorschläge', () => {
  it('auch ganz ohne Rezepte, passend zu Jahreszeit und Ernährung', () => {
    const all = titles({ count: 100 })
    expect(all.length).toBeGreaterThan(30)
    expect(all).toContain('Grünkohl-Eintopf'); expect(all).not.toContain('Spargel mit Kartoffeln'); expect(all).not.toContain('Gulasch')
    expect(titles({ count: 100, diet: 'vegan' })).not.toContain('Käsespätzle'); expect(titles({ count: 100, diet: 'alles' })).toContain('Gulasch')
  })
  it('eigene Rezepte zuerst, Saison ganz vorn, Beilagen und Gesperrtes nie', () => {
    const recipes = [r('Zupfbrot'), r('Lauchpfanne', '2 Stangen Lauch'), r('Krautsalat', '1 Zwiebel', { course: 'side' }), r('Mag keiner', '1 Zwiebel', { blocked: true })]
    const got = ideas({ ...base, recipes, count: 100 })
    expect(got[0]).toEqual({ title: 'Lauchpfanne', recipeId: 'Lauchpfanne', why: 'Lauch hat Saison' }); expect(got[1]!.title).toBe('Zupfbrot')
    expect(got.map((i) => i.title)).not.toContain('Krautsalat'); expect(got.map((i) => i.title)).not.toContain('Mag keiner')
  })
  it('nichts, was gerade geplant, gemerkt, neulich gegessen oder weggeklickt ist', () => {
    const plan: PlanEntry[] = [{ id: '1', date: '2027-01-02', title: 'Pizza' }, { id: '2', date: null, title: 'Raclette' }, { id: '3', date: '2026-12-20', title: 'Linsensuppe' }, { id: '4', date: '2026-10-01', title: 'Omas Auflauf' }]
    const got = titles({ plan, hidden: ['Kartoffelsuppe'], count: 100 })
    for (const t of ['Pizza', 'Raclette', 'Linsensuppe', 'Kartoffelsuppe']) expect(got).not.toContain(t)
    expect(got[0]).toBe('Omas Auflauf')
  })
  it('„Andere“ blättert weiter und fängt am Ende wieder vorn an', () => {
    const all = titles({ count: 100 }), pages = Array.from({ length: Math.ceil(all.length / 5) }, (_, page) => titles({ page })).flat()
    expect(new Set(pages)).toEqual(new Set(all))
  })
})

describe('Seitentitel', () => {
  const page = (head: string, url = 'https://www.kochseite.de/rezepte/1') => pageFromHtml(`<html><head>${head}</head></html>`, url)
  it('ohne den Namen der Webseite dahinter', () => {
    expect(page('<title>K&auml;sesp&auml;tzle vom Blech | Kochseite</title>')?.title).toBe('Käsespätzle vom Blech')
    expect(page('<title>egal</title><meta property="og:title" content="Pizza - ganz einfach"><meta content="Mein Blog" property="og:site_name">')?.title).toBe('Pizza - ganz einfach')
    expect(page('<meta name="og:title" content="Linsen-Dal – Mein Blog"><meta property="og:site_name" content="Mein Blog">')?.title).toBe('Linsen-Dal')
  })
  it('Vorschaubild nur über https, ohne Titel nichts', () => {
    expect(page('<title>A</title><meta property="og:image" content="https://x.de/a.jpg">')?.imageUrl).toBe('https://x.de/a.jpg')
    expect(page('<title>A</title><meta property="og:image" content="http://x.de/a.jpg">')?.imageUrl).toBeUndefined()
    expect(page('')).toBeUndefined()
  })
  it('ersetzt nur den Platzhalter, im Rezept und in der Woche', () => {
    const url = 'https://www.kochseite.de/rezepte/1', known = { id: 'r1', title: linkTitle(url), source: 'web' as const, url, ingredients: [] }, page: Recipe = { title: 'Omas Gratin', source: 'web', url, servings: 4, ingredients: [{ name: 'Kartoffeln' }] }
    const plan: PlanEntry[] = [{ id: 'p1', date: '2027-01-02', title: 'kochseite.de', recipeId: 'r1' }, { id: 'p2', date: '2027-01-03', title: 'Selbst benannt', recipeId: 'r1' }]
    expect(linkPatch(known, page, plan)).toEqual([{ type: 'recipe', id: 'r1', patch: { title: 'Omas Gratin', ingredients: [{ name: 'Kartoffeln' }], servings: 4 } }, { type: 'plan', id: 'p1', patch: { title: 'Omas Gratin' } }])
    expect(linkPatch({ ...known, title: 'Mein Name', servings: 2, ingredients: [{ name: 'Mehl' }] }, page, plan)).toEqual([])
  })
  it('lässt weg, was der Server nicht annehmen würde, statt alles zu verlieren', () => {
    const url = 'https://www.kochseite.de/rezepte/1'
    expect(linkPatch({ id: 'r1', title: 'kochseite.de', source: 'web', url, ingredients: [] }, { title: 'Gratin', source: 'web', url, minutes: 99_999, ingredients: [{ name: 'x'.repeat(500) }] }, [])).toEqual([{ type: 'recipe', id: 'r1', patch: { title: 'Gratin', ingredients: [{ name: 'x'.repeat(120) }] } }]) // Zutaten werden gekürzt, die unmögliche Zeit fällt weg
  })
})
