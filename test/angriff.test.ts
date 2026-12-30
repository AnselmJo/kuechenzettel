// Was die Durchsicht vom 30.12.2026 gefunden hat und ohne echten Server prüfbar ist
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it, vi } from 'vitest'
import { isCookidoo, parseImport } from '../src/core/import.ts'
import { linkTitle } from '../src/core/plan.ts'
import { pageFromHtml, recipeFromHtml } from '../src/core/schema-org.ts'

vi.mock('cloudflare:workers', () => ({ DurableObject: class { ctx: unknown; env: unknown; constructor(ctx: unknown, env: unknown) { this.ctx = ctx; this.env = env } } }))
vi.stubGlobal('WebSocketRequestResponsePair', class {})
const { Guard } = await import('../src/server/guard.ts'), { Household } = await import('../src/server/household.ts')
const memory = () => {
  const db = new DatabaseSync(':memory:')
  return { exec: (text: string, ...values: (string | number | null)[]) => { if (/^\s*-- /.test(text)) { db.exec(text); return { toArray: () => [], one: () => undefined } } const rows = db.prepare(text).all(...values); return { toArray: () => rows, one: () => rows[0] } } }
}

describe('Bremse', () => {
  const sql = memory()
  const wake = () => new Guard({ storage: { sql } } as never, {} as never) // Cloudflare legt sie nach zehn Sekunden Ruhe schlafen
  const limits = (from: string) => [{ key: from, max: 3, seconds: 60 }, { key: 'alle', max: 5, seconds: 3600 }]
  it('merkt sich die Versuche auch über den Schlaf', () => {
    expect([1, 2, 3].map(() => wake().allow(limits('a')))).toEqual([true, true, true])
    expect(wake().allow(limits('a'))).toBe(false)
  })
  it('Abgelehntes zählt nicht mit, sonst sperrt einer alle aus', () => {
    for (let i = 0; i < 20; i++) expect(wake().allow(limits('a'))).toBe(false)
    expect(wake().allow(limits('b'))).toBe(true)
  })
  it('nach der Zeit geht es weiter', () => {
    vi.useFakeTimers({ now: Date.now() + 61_000 })
    expect(wake().allow(limits('a'))).toBe(true)
    vi.useRealTimers()
  })
})

describe('ein Mitglied will den Speicher füllen', () => {
  const sql = memory(), who = { id: 'gast', name: 'Gast' }, admin = { id: 'chef', name: 'Chef' }
  const home = new Household({ storage: { sql, transactionSync: (f: () => unknown) => f() }, getWebSockets: () => [], setWebSocketAutoResponse: () => {} } as never, {} as never)
  let n = 0
  const write = (by: typeof who, patch: object | null, id = `r${++n}`, type = 'recipe') => home.change(by, { opId: `op-${++n}`, label: 'x', records: [{ type, id, patch } as never] }, JSON.stringify(patch).length)
  const count = (text: string) => (sql.exec(text).one() as { n: number }).n
  home.found('Test', null, admin); home.join(who, 'link')
  const heavy = { title: 'Dick', steps: Array.from({ length: 100 }, () => 'x'.repeat(2990)) } // rund 300 000 Zeichen
  it('große Datensätze zählen mehr, am nächsten Tag geht es weiter', () => {
    let ok = 0; while (ok < 100 && !write(who, heavy)) ok++
    expect(ok).toBeGreaterThan(20); expect(ok).toBeLessThan(28)
    expect(write(admin, { title: 'Suppe' })).toBeUndefined()
    vi.useFakeTimers({ now: Date.now() + 86_400_000 }); expect(write(who, { title: 'Morgen' })).toBeUndefined(); vi.useRealTimers()
  })
  it('ist der Haushalt voll, geht nur noch Löschen. Danach ist wieder Platz', () => {
    let last: string | undefined; for (let i = 0; i < 20 && !last; i++) last = write(admin, heavy, `voll-${i}`)
    expect(last).toBe('der Speicher ist voll')
    for (let i = 0; i < 3; i++) expect(write(admin, null, `voll-${i}`)).toBeUndefined()
    expect(write(admin, { title: 'passt' })).toBeUndefined()
  })
  it('der Verlauf wächst nicht mit, auch wenn jede Änderung groß ist', () => {
    for (let day = 1; day < 4; day++) { vi.useFakeTimers({ now: Date.now() + day * 86_400_000 * 2 }); for (let i = 0; i < 60; i++) write(who, { favorite: i % 2 === 0 }, 'r1'); vi.useRealTimers() }
    expect(count('select coalesce(sum(length(records)), 0) as n from changes')).toBeLessThan(45_000_000)
    expect(count('select count(*) as n from changes')).toBeGreaterThan(20)
  })
})

describe('kaputte und falsche Links', () => {
  it('ein ungültiger Link reißt nichts mit', () => {
    expect(linkTitle('https://a:b:c/')).toBeTruthy()
    expect(parseImport('https://a:b:c/', { today: '2026-12-30' }).kind).not.toBe('links')
    expect(parseImport('https://a:b:c/ https://cookidoo.de/recipes/recipe/de-DE/r1', { today: '2026-12-30' })).toMatchObject({ kind: 'links', links: ['https://cookidoo.de/recipes/recipe/de-DE/r1'] })
  })
  it('Cookidoo ist nur Cookidoo', () => {
    for (const ok of ['https://cookidoo.de/recipes/recipe/de-DE/r1', 'https://www.cookidoo.at/', 'https://cookidoo.international', 'https://cookidoo.co.uk/x', 'https://cookidoo.thermomix.com/x']) expect(isCookidoo(ok), ok).toBe(true)
    for (const bad of ['https://cookidoo.boese.example/x', 'https://cookidoo.de.boese.example/', 'https://cookidoo.de@boese.example/', 'https://cookidoo.de:8443/', 'https://nichtcookidoo.de/']) expect(isCookidoo(bad), bad).toBe(false)
  })
})

describe('bösartige Webseiten', () => {
  it('kosten keine Rechenzeit', () => {
    const start = performance.now()
    for (const bait of ['<meta ', '<title>', '<script type="application/ld+json">', '<script ', '<', '<b ']) { const html = bait.repeat(300_000 / bait.length); pageFromHtml(html, 'https://example.org/'); recipeFromHtml(html, 'https://example.org/') }
    recipeFromHtml(`<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', name: '<'.repeat(100_000), recipeIngredient: ['1 '.repeat(50_000), ' '.repeat(100_000) + 'x'], recipeInstructions: `.${' '.repeat(100_000)}x` })}</script>`, 'https://example.org/')
    expect(performance.now() - start).toBeLessThan(1500)
  }, 60_000)
})
