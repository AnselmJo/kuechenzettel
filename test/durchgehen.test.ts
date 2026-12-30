// Vor dem Senden durchgehen: eine Liste für die ganze Planung. Was abgewählt wird, haben wir, und zwar für alle Gerichte in diesem Zeitraum
import { describe, expect, it } from 'vitest'
import { bookSent, buildDemand, decide, sourcesFromPlan, type Need, type SentRow } from '../src/core/demand.ts'
import type { PlanEntry } from '../src/core/types.ts'
import { formatAmount } from '../src/core/units.ts'
import { catalog, entry, recipe } from './helpers.ts'

const curry = recipe('Curry', 4, '2 Zwiebeln\n1 Dose Kokosmilch'), suppe = recipe('Suppe', 4, '3 Zwiebeln\n500 g Möhren'), quiche = recipe('Quiche', 4, '1 Zwiebel\n200 g Lauch')
const recipes = new Map([curry, suppe, quiche].map((r) => [r.id!, r]))
const week: PlanEntry[] = [entry('a', '2027-01-01', 'Curry', 4), entry('b', '2027-01-03', 'Suppe', 4)]
const look = (plan: PlanEntry[], have: Record<string, string> = {}, sent: SentRow[] = [], to = '2027-01-07', from = '2027-01-01', removed: string[] = []) => buildDemand({ sources: sourcesFromPlan(plan, recipes, from, to), catalog, have, sent, removed })
const show = (needs: Need[]) => Object.fromEntries(needs.map((n) => [n.name, `${n.checked ? 'kaufen' : n.state} ${n.delta.flatMap((d) => d.amounts).map((a) => (a.value < 0 ? `minus ${formatAmount({ ...a, value: -a.value })}` : formatAmount(a))).join(' + ')}`.trim()]))
const without = (needs: Need[], ...names: string[]) => needs.map((n) => (names.includes(n.name) ? { ...n, checked: false } : n))

describe('abwählen gilt für die ganze Planung', () => {
  it('eine Zeile je Zutat, über alle Gerichte zusammengezählt', () => { expect(show(look(week))).toEqual({ Kokosmilch: 'kaufen 1 Dose', Möhren: 'kaufen 500 g', Zwiebeln: 'kaufen 5' }) })
  it('Abgewähltes kommt nicht wieder, bleibt aber sichtbar mit voller Menge', () => {
    const have = decide({}, without(look(week), 'Zwiebeln'), '2027-01-07', '2027-01-01')
    expect(have).toEqual({ Zwiebeln: '2027-01-07' })
    expect(show(look(week, have))).toEqual({ Kokosmilch: 'kaufen 1 Dose', Möhren: 'kaufen 500 g', Zwiebeln: 'home 5' })
  })
  it('kommt ein Gericht im selben Zeitraum dazu, gilt es dort auch', () => { expect(show(look([...week, entry('c', '2027-01-05', 'Quiche', 4)], { Zwiebeln: '2027-01-07' }))).toMatchObject({ Zwiebeln: 'home 6', Lauch: 'kaufen 200 g' }) })
  it('für die Tage danach wird neu gefragt, nur mit deren Menge', () => { expect(show(look([...week, entry('c', '2027-01-09', 'Quiche', 4)], { Zwiebeln: '2027-01-07' }, [], '2027-01-14'))).toMatchObject({ Zwiebeln: 'kaufen 1' }) })
  it('wieder angehakt zählt es wieder, der Rest vom Gemerkten bleibt', () => {
    const needs = look(week, { Zwiebeln: '2027-01-07', Möhren: '2027-01-07' }).map((n) => (n.name === 'Zwiebeln' ? { ...n, checked: true } : n))
    expect(decide({ Zwiebeln: '2027-01-07', Möhren: '2027-01-07', Uralt: '2026-12-24' }, needs, '2027-01-07', '2027-01-01')).toEqual({ Möhren: '2027-01-07' }) // Vergangenes fällt weg
  })
  it('eine kürzere Planung verkürzt nichts', () => { expect(decide({ Lauch: '2027-01-20' }, without(look([entry('c', '2027-01-02', 'Quiche', 4)], {}, [], '2027-01-04'), 'Lauch'), '2027-01-04', '2027-01-01')).toEqual({ Lauch: '2027-01-20' }) })
})

describe('Abwählen und schon Gesendetes', () => {
  const sent = bookSent([], look(week))
  it('Mehrbedarf abgewählt: nichts wird nachgefordert und nichts wieder abgezogen', () => {
    const more = [entry('a', '2027-01-01', 'Curry', 8), week[1]!], need = look(more, {}, sent)
    expect(show(need)).toMatchObject({ Zwiebeln: 'kaufen 2', Kokosmilch: 'kaufen 1 Dose' })
    const have = decide({}, without(need, 'Zwiebeln'), '2027-01-07', '2027-01-01')
    expect(show(look(more, have, sent))).toMatchObject({ Zwiebeln: 'home 2', Kokosmilch: 'kaufen 1 Dose' })
  })
  it('„weniger gebraucht“ abgewählt bleibt weg', () => {
    const need = look([week[0]!], {}, sent, undefined, undefined, ['b']); expect(show(need)).toMatchObject({ Möhren: 'kaufen minus 500 g' })
    const have = decide({}, without(need, 'Möhren'), '2027-01-07', '2027-01-01')
    expect(show(look([week[0]!], have, sent, undefined, undefined, ['b']))).toMatchObject({ Möhren: 'sent minus 500 g', Zwiebeln: 'kaufen minus 3' })
  })
  it('ohne Entscheidung wird nichts gemerkt: Vorrat, Grundzutat und Gesendetes', () => {
    const needs = buildDemand({ sources: sourcesFromPlan(week, recipes, '2027-01-01', '2027-01-07'), catalog, staples: ['Zwiebeln'], pantry: [{ id: 'p', name: 'Möhren', state: 'have', always: true }], sent: sent.filter((r) => r.itemId === 'Kokosmilch') })
    expect(decide({}, needs, '2027-01-07', '2027-01-01')).toEqual({})
  })
})
