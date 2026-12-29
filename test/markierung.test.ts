// Markierungen aus Bring! und das Zusammenzählen mit dem, was schon auf der Liste steht.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startFakeBring, type FakeBring } from '../scripts/bring-attrappe.ts'
import { Bring, type BringError } from '../src/bring/client.ts'
import { buildDemand } from '../src/core/demand.ts'
import { applyChanges, inverse, moveItem, planChange } from '../src/core/lists.ts'
import { fixedMarks, fixMarks, flipMark, markNames, type Mark } from '../src/core/marks.ts'
import { reconcile } from '../src/core/reconcile.ts'
import { addTo } from '../src/core/spec.ts'
import type { BringItem } from '../src/core/types.ts'
import { readAmount } from '../src/core/units.ts'
import { catalog, ing } from './helpers.ts'

const needs = (lines: string, marks?: Mark[]) => buildDemand({ sources: [{ id: 'import:x', ingredients: ing(lines) }], catalog }).map((n) => ({ ...n, ...(marks && { marks }) }))
const amounts = (...list: string[]) => list.map((l) => readAmount(l)!.amount)
let n = 0
const newId = () => `neu-${++n}`

describe('Mengen zusammenzählen', () => {
  const add = (theirs: string, ...more: string[]) => { const r = addTo(theirs, amounts(...more)); return r.rest.length ? `${r.spec} | Rest ${r.rest.length}` : r.spec }
  it('gleiche Art ergibt eine Zahl', () => expect([add('1', '1'), add('200 g', '300 g'), add('1 kg', '500 g'), add('1 Dose', '2 Dosen'), add('1 Stück', '2')]).toEqual(['2', '500 g', '1½ kg', '3 Dosen', '3 Stück']))
  it('Wörter anderer bleiben stehen', () => expect([add('zum Schlagen + 400 ml', '200 ml'), add('zum Schlagen', '200 ml'), add('ca. 200 g', '100 g'), add('1, bio', '1'), add('2 x 400 g', '400 g'), add('200 g', '1 Dose')]).toEqual(['zum Schlagen + 600 ml', 'zum Schlagen | Rest 1', 'ca. 200 g | Rest 1', '1, bio | Rest 1', '2 x 400 g | Rest 1', '200 g | Rest 1']))
  it('neue Liste in die bestehende: Tomatenmark 1 und 1 ergibt 2, und zurück', () => {
    const purchase: BringItem[] = [{ uuid: 'a', itemId: 'Tomatenmark', specification: '1' }, { uuid: 'b', itemId: 'Milch', specification: '1 l' }, { uuid: 'c', itemId: 'Brot', specification: 'vom Bäcker' }]
    const r = reconcile({ needs: needs('1 Tomatenmark\n2 l Milch\n1 Brot\nButter'), purchase, newId }), after = applyChanges(purchase, r.changes)
    expect(after.map((i) => `${i.itemId}: ${i.specification}`)).toEqual(['Tomatenmark: 2', 'Milch: 3 l', 'Brot: vom Bäcker + 1', 'Butter: '])
    expect(applyChanges(after, r.undo)).toEqual(purchase)
  })
})

describe('Markierungen', () => {
  it('neue Artikel bekommen sie, vorhandene behalten ihre eigenen dazu', () => {
    const purchase: BringItem[] = [{ uuid: 'a', itemId: 'Milch', specification: '1 l', marks: ['discounted'] }]
    const r = reconcile({ needs: needs('1 l Milch\n1 Brot', ['urgent']), purchase, newId }), after = applyChanges(purchase, r.changes)
    expect(after.map((i) => [i.itemId, i.specification, i.marks])).toEqual([['Milch', '2 l', ['urgent', 'discounted']], ['Brot', '1', ['urgent']]])
    expect(applyChanges(after, r.undo)).toEqual(purchase)
  })
  it('ändern, abhaken und verschieben nehmen sie mit, zurück stellt sie wieder her', () => {
    const list: BringItem[] = [{ uuid: 'a', itemId: 'Milch', specification: '1 l', marks: ['urgent'] }]
    for (const change of [{ itemId: 'Milch', spec: '2 l', uuid: 'a', operation: 'TO_PURCHASE' as const }, { itemId: 'Milch', spec: '', uuid: 'a', operation: 'TO_RECENTLY' as const }, { itemId: 'Milch', spec: '', uuid: 'a', operation: 'ATTRIBUTE_UPDATE' as const, marks: [] }])
      expect(applyChanges(applyChanges(list, [change]), inverse(list, [change]))).toEqual(list)
    const [, to] = moveItem(list[0]!, '1 l', 'x', 'y', [], newId)
    expect(applyChanges([], to!.changes)[0]).toMatchObject({ itemId: 'Milch', specification: '1 l', marks: ['urgent'] })
  })
  it('fest je Artikel, Einzahl oder Mehrzahl ist egal', () => {
    const fixed = fixMarks({}, 'Windel', flipMark(['discounted'], 'urgent'))
    expect([fixed, fixedMarks(fixed, 'Windeln'), fixedMarks(fixed, 'Brot'), fixMarks(fixed, 'Windeln', []), markNames(['convenient', 'urgent'])]).toEqual([{ Windel: 'urgent,discounted' }, ['urgent', 'discounted'], [], {}, ['Dringend', 'Wenn’s passt']])
  })
})

describe('gegen die Attrappe', () => {
  let fake: FakeBring, bring: Bring
  beforeAll(async () => { fake = await startFakeBring(); bring = new Bring({ baseUrl: fake.url, wait: async () => {} }); await bring.login('test@example.org', 'geheim') })
  beforeEach(() => { fake.noMarks = false; fake.lists.get('liste-1')!.purchase = [] })
  afterAll(() => fake.close())
  const send = (lines: string, marks?: Mark[]) => bring.read('liste-1').then(({ purchase }) => bring.send('liste-1', reconcile({ needs: needs(lines, marks), purchase, newId }).changes))
  it('gehen in einer eigenen Anfrage nach den Artikeln und kommen so zurück', async () => {
    expect(await send('1 l Milch\n1 Brot', ['urgent', 'convenient'])).toBe(2)
    expect((await bring.read('liste-1')).purchase.map((i) => [i.itemId, i.marks])).toEqual([['Brot', ['urgent', 'convenient']], ['Milch', ['urgent', 'convenient']]])
    expect(fake.lists.get('liste-1')!.purchase[0]!.attributes).toEqual([{ type: 'PURCHASE_CONDITIONS', content: { urgent: true, discounted: false, convenient: true } }])
  })
  it('leere und fremde Merkmale stören nicht', async () => {
    fake.lists.get('liste-1')!.purchase = [{ uuid: 'a', itemId: 'Milch', specification: '', attributes: [{ type: 'PURCHASE_CONDITIONS', content: {} }] }, { uuid: 'b', itemId: 'Brot', specification: '', attributes: [{ type: 'RETAIL_PRODUCT', content: { urgent: true } }] }]
    expect((await bring.read('liste-1')).purchase.map((i) => i.marks)).toEqual([undefined, undefined])
  })
  it('lehnt Bring! nur die Markierung ab, stehen die Artikel trotzdem da und es wird gemeldet', async () => {
    fake.noMarks = true
    expect(await send('1 l Milch', ['urgent']).catch((e: BringError) => e.kind)).toBe('marks')
    expect((await bring.read('liste-1')).purchase.map((i) => i.itemId)).toEqual(['Milch'])
  })
})

describe('Änderungen von Hand gegen den frischen Stand', () => {
  const a: BringItem = { uuid: '1', itemId: 'Milch', specification: '1 l' }
  it('inzwischen Abgehaktes kommt durch Ändern oder Verschieben nicht wieder', () => {
    expect(planChange([{ listUuid: 'x', changes: [{ itemId: 'Milch', spec: '2 l', uuid: '1', operation: 'TO_PURCHASE' }] }], () => []).gone).toEqual(['Milch'])
    expect(planChange(moveItem(a, '1 l', 'x', 'y', [], newId), () => []).gone).toEqual(['Milch'])
  })
  it('doppelt abhaken ist kein Fehler, verschieben legt erst an und nimmt dann weg', () => {
    expect(planChange([{ listUuid: 'x', changes: [{ itemId: 'Milch', spec: '', uuid: '1', operation: 'TO_RECENTLY' }] }], () => [])).toEqual({ parts: [], back: [], gone: [] })
    const plan = planChange(moveItem(a, '1 l', 'x', 'y', [], newId), (id) => (id === 'x' ? [a] : []))
    expect([plan.gone, plan.parts.map((p) => p.listUuid)]).toEqual([[], ['y', 'x']])
    const lists = new Map(plan.parts.map((p) => [p.listUuid, applyChanges(p.listUuid === 'x' ? [a] : [], p.changes)]))
    expect(plan.back.map((p) => [p.listUuid, applyChanges(lists.get(p.listUuid)!, p.changes)])).toEqual([['y', []], ['x', [a]]])
  })
})
