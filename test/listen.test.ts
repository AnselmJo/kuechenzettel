// Mehrere Listen: verteilen, von Hand ändern, verschieben, zurück.
import { describe, expect, it } from 'vitest'
import { createCatalog } from '../src/bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../src/bring/catalog-fallback.ts'
import { bookSent, buildDemand, type NeedSource } from '../src/core/demand.ts'
import { applyChanges, assignTo, bookedLists, fixedList, inverse, moveBooks, moveItem, planChange, splitByList, tickOff, visibleLists, type Book } from '../src/core/lists.ts'
import { reconcile } from '../src/core/reconcile.ts'
import { shortSpec } from '../src/core/spec.ts'
import type { BringChange, BringItem } from '../src/core/types.ts'
import { makeAmount } from '../src/core/units.ts'

const catalog = createCatalog(FALLBACK_ARTICLES)
const item = (uuid: string, itemId: string, specification = ''): BringItem => ({ uuid, itemId, specification })
let n = 0
const newId = () => `neu-${++n}`

describe('welche Listen man sieht', () => {
  const all = ['a', 'b', 'c'].map((listUuid) => ({ listUuid, name: listUuid }))
  const ids = (order: string[], hidden: string[] = [], main = 'a') => visibleLists(all, order, hidden, main).map((l) => l.listUuid)
  it('alle in der gewählten Reihenfolge, neue kommen von selbst hinten dazu', () => expect([ids([]), ids(['c', 'a']), ids(['weg', 'b'])]).toEqual([['a', 'b', 'c'], ['c', 'a', 'b'], ['b', 'a', 'c']]))
  it('ausgeblendete fehlen, die Hauptliste nie', () => expect([ids([], ['b']), ids(['c', 'b', 'a'], ['a', 'c'])]).toEqual([['a', 'c'], ['b', 'a']]))
})

describe('Text auf der Kachel', () => {
  it('ohne Gericht, Zusätze und Fremdes bleiben', () => expect([shortSpec('200 ml · laktosefrei · Curry, Dal', ['Curry', 'Dal']), shortSpec('Curry', ['Curry']), shortSpec('für Oma · Curry'), shortSpec('2 l', ['Curry'])]).toEqual(['200 ml · laktosefrei', '', 'für Oma · Curry', '2 l']))
})

describe('feste Listen', () => {
  it('Einzahl oder Mehrzahl ist egal, je Artikel gibt es nur eine', () => {
    const one = assignTo({ Zwiebel: 'markt', Milch: 'x' }, 'Zwiebeln', 'laden')
    expect(one).toEqual({ Milch: 'x', Zwiebeln: 'laden' })
    expect([fixedList(one, 'Zwiebel'), fixedList(one, 'Brot'), fixedList(assignTo(one, 'Zwiebel', undefined), 'Zwiebeln')]).toEqual(['laden', undefined, undefined])
    expect(splitByList([{ itemId: 'Zwiebel' }], 'zuhause', one, ['zuhause', 'laden'])).toEqual([{ listUuid: 'laden', items: [{ itemId: 'Zwiebel' }] }])
    // Steht im eingefügten Text „# Zuhause“ darüber, gilt das
    expect(splitByList([{ itemId: 'Zwiebel' }], 'laden', one, ['zuhause', 'laden'], undefined, () => 'zuhause')).toEqual([{ listUuid: 'zuhause', items: [{ itemId: 'Zwiebel' }] }])
  })
})

describe('von Hand ändern', () => {
  const list = [item('1', 'Milch', '1 l'), item('2', 'Brot'), item('3', 'Milch', 'für Oma')]
  it('abhaken, ändern, dazu, und genau so zurück', () => {
    const changes: BringChange[] = [tickOff(list[2]!), { itemId: 'Milch', spec: '2 l', uuid: '1', operation: 'TO_PURCHASE' }, { itemId: 'Eier', spec: '6', uuid: '4', operation: 'TO_PURCHASE' }, tickOff(item('99', 'Salz'))]
    const after = applyChanges(list, changes)
    expect(after).toEqual([item('1', 'Milch', '2 l'), item('2', 'Brot'), item('4', 'Eier', '6')])
    expect(new Set(applyChanges(after, inverse(list, changes)))).toEqual(new Set(list))
  })
  it('verschieben lässt fremden Text auf der anderen Liste stehen', () => {
    const go = (there: BringItem[], spec = '2 l') => moveItem(list[0]!, spec, 'a', 'b', there, newId)[1]!.changes.map(({ spec, uuid }) => [spec, uuid?.slice(0, 3)])
    expect([go([]), go([item('9', 'Milch', 'bio')]), go([item('9', 'Milch', '2 l')]), go([item('9', 'Milch', 'x'.repeat(190))])]).toEqual([[['2 l', 'neu']], [['bio + 2 l', '9']], [], [['2 l', 'neu']]])
  })
  it('umbenennen: neuer Name, gleiche Liste, mit Weg zurück', () => {
    const lists = new Map([['a', list]]), read = (l: string) => lists.get(l) ?? []
    const run = (parts: ReturnType<typeof moveItem>, trusted = false) => { const plan = planChange(parts, read, trusted); for (const p of plan.parts) lists.set(p.listUuid, applyChanges(read(p.listUuid), p.changes)); return plan }
    const names = () => read('a').map((i) => `${i.itemId}: ${i.specification}`).sort()
    const { back, gone } = run(moveItem({ ...list[1]!, marks: ['urgent'] }, 'dunkel', 'a', 'a', list, newId, 'Vollkornbrot'))
    expect([names(), gone, read('a').find((i) => i.itemId === 'Vollkornbrot')?.marks]).toEqual([['Milch: 1 l', 'Milch: für Oma', 'Vollkornbrot: dunkel'], [], ['urgent']])
    run(back, true)
    expect(names()).toEqual(['Brot: ', 'Milch: 1 l', 'Milch: für Oma'])
    // Den neuen Namen gibt es schon: dort steht danach beides
    run(moveItem(list[1]!, 'dunkel', 'a', 'a', list, newId, 'Milch'))
    expect(names()).toEqual(['Milch: 1 l + dunkel', 'Milch: für Oma'])
  })
  it('umbenennen, was gerade jemand abgehakt hat, bringt nichts zurück', () => {
    expect(planChange(moveItem(list[1]!, '', 'a', 'a', list, newId, 'Vollkornbrot'), () => [list[0]!]).gone.length).toBeGreaterThan(0)
  })
  it('unsere Vermerke bleiben beim Umbenennen, wo sie sind', () => {
    const book: Book = { rows: [{ source: 'x', itemId: 'Brot', name: 'Brot', amounts: [] } as unknown as Book['rows'][number]], written: [] }
    expect(moveBooks(moveItem(list[1]!, '', 'a', 'a', list, newId, 'Vollkornbrot'), () => book).get('a')!.rows).toHaveLength(1)
  })
})

// Der Weg aus der App nachgestellt: rechnen, verteilen, senden, buchen
function household() {
  const bring = new Map<string, BringItem[]>([['a', []], ['b', []]]), books = new Map<string, Book>()
  const read = (l: string): Book => books.get(l) ?? { rows: [], written: [] }
  const send = (sources: NeedSource[], assign: Record<string, string> = {}, removed: string[] = []) => {
    const rows = [...books].map(([l, b]) => [l, b.rows] as [string, Book['rows']])
    const needs = buildDemand({ sources, catalog, sent: rows.flatMap(([, r]) => r), removed }).filter((x) => x.checked)
    for (const { listUuid, items } of splitByList(needs, 'a', assign, ['a', 'b'], bookedLists(needs, removed, rows))) {
      const plan = reconcile({ needs: items, purchase: bring.get(listUuid)!, written: read(listUuid).written, showDishes: false, newId })
      bring.set(listUuid, applyChanges(bring.get(listUuid)!, plan.changes)); books.set(listUuid, { rows: bookSent(read(listUuid).rows, items, removed), written: plan.written })
    }
    return needs.length
  }
  const move = (from: string, to: string) => {
    const parts = moveItem(bring.get(from)![0]!, bring.get(from)![0]!.specification, from, to, bring.get(to)!, newId)
    const moved = moveBooks(parts, read)
    for (const p of parts) bring.set(p.listUuid, applyChanges(bring.get(p.listUuid)!, p.changes))
    moved.forEach((b, l) => books.set(l, b))
  }
  const look = () => [...bring].map(([l, items]) => `${l}: ${items.map((i) => `${i.itemId} ${i.specification}`).join(', ')}`)
  return { send, move, look }
}
const rice = (id: string, grams: number): NeedSource => ({ id, ingredients: [{ name: 'Reis', amount: makeAmount(grams, 'g')! }] })

describe('verteilt senden', () => {
  it('auf der festen Liste Gebuchtes gilt als gesendet', () => {
    const h = household()
    expect([h.send([rice('1', 200)], { Reis: 'b' }), h.send([rice('1', 200)], { Reis: 'b' })]).toEqual([1, 0])
    expect(h.look()).toEqual(['a: ', 'b: Reis 200 g'])
  })
  it('neue feste Liste mitten in der Woche: Der Rest geht zur bisherigen Kachel', () => {
    const h = household()
    h.send([rice('1', 200)]); h.send([rice('1', 200), rice('2', 100)], { Reis: 'b' })
    expect(h.look()).toEqual(['a: Reis 300 g', 'b: '])
  })
  it('nach dem Verschieben zählt die neue Liste, auch wenn das Gericht wegfällt', () => {
    const h = household()
    h.send([rice('1', 200)]); h.move('a', 'b')
    expect(h.look()).toEqual(['a: ', 'b: Reis 200 g'])
    expect(h.send([rice('1', 200)])).toBe(0)
    h.send([rice('1', 350)])
    expect(h.look()).toEqual(['a: ', 'b: Reis 350 g'])
    h.send([], {}, ['1'])
    expect(h.look()).toEqual(['a: ', 'b: '])
  })
})
