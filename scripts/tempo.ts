// Misst, wie lange der Weg vom Text bis zur Liste dauert.
//   npm run tempo
import { startFakeBring } from './bring-attrappe.ts'
import { Bring } from '../src/bring/client.ts'
import { createCatalog } from '../src/bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../src/bring/catalog-fallback.ts'
import { buildDemand } from '../src/core/demand.ts'
import { parseImport } from '../src/core/import.ts'
import { reconcile } from '../src/core/reconcile.ts'

const catalog = createCatalog(FALLBACK_ARTICLES)
const names = Object.values(FALLBACK_ARTICLES)
const units = ['g', 'ml', 'EL', 'Pck.', 'Dose', '']
const text = (n: number) => Array.from({ length: n }, (_, i) => `- ${(i % 9) + 1} ${units[i % 6]} ${i < names.length ? names[i] : `Zutat ${i}`}, ${i % 3 ? 'Bio' : 'laktosefrei'}`).join('\n')
const median = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]!
const ms = (n: number) => `${n < 10 ? n.toFixed(1) : n.toFixed(0)} ms`.padStart(8)

const fake = await startFakeBring()
console.log('Rechnen auf dem Gerät (Median aus 30 Läufen)\n\nArtikel  erkennen  zusammenfassen  abgleichen')
for (const n of [10, 50, 100, 200, 500]) {
  const a: number[] = [], b: number[] = [], c: number[] = []
  for (let i = 0; i < 30; i++) {
    let t = performance.now()
    const r = parseImport(text(n), { today: '2026-12-29' })
    if (r.kind !== 'list') throw new Error(r.kind)
    a.push(performance.now() - t); t = performance.now()
    const needs = buildDemand({ sources: [{ id: 'x', ingredients: r.lists[0]!.items }], catalog })
    b.push(performance.now() - t); t = performance.now()
    reconcile({ needs, purchase: names.slice(0, 40).map((itemId) => ({ itemId, specification: '' })) })
    c.push(performance.now() - t)
  }
  console.log(`${String(n).padStart(7)} ${ms(median(a))}        ${ms(median(b))}    ${ms(median(c))}`)
}

for (const latency of [80, 200]) {
  fake.latency = latency
  console.log(`\nSenden bei ${latency} ms Antwortzeit je Anfrage\n\nArtikel  Küchenzettel (gebündelt)  einzeln wie bisher üblich`)
  for (const n of [10, 50, 100]) {
    const bring = new Bring({ baseUrl: fake.url })
    await bring.login('test@example.org', 'geheim')
    const changes = Array.from({ length: n }, (_, i) => ({ itemId: `Artikel ${i}`, spec: '', uuid: `t${latency}-${n}-${i}`, operation: 'TO_PURCHASE' as const }))
    let t = performance.now()
    await bring.send('liste-1', changes)
    const together = performance.now() - t
    t = performance.now()
    if (n <= 50 || latency < 100) for (const c of changes) await bring.send('liste-1', [c])
    const single = n <= 50 || latency < 100 ? ms(performance.now() - t) : '        –'
    console.log(`${String(n).padStart(7)}                 ${ms(together)}                   ${single}`)
  }
}
await fake.close()
