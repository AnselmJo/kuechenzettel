// Was die Durchsicht vom 30.12.2026 gefunden hat und ohne echten Server prüfbar ist
import { describe, expect, it, vi } from 'vitest'
import { isCookidoo, parseImport } from '../src/core/import.ts'
import { pageText } from '../src/core/pdf.ts'
import { linkTitle } from '../src/core/plan.ts'
import { pageFromHtml, recipeFromHtml } from '../src/core/schema-org.ts'
import { memory } from './datenbank.ts'

vi.mock('cloudflare:workers', () => ({ DurableObject: class { ctx: unknown; env: unknown; constructor(ctx: unknown, env: unknown) { this.ctx = ctx; this.env = env } } }))
vi.stubGlobal('WebSocketRequestResponsePair', class {})
const { Guard } = await import('../src/server/guard.ts'), { Household } = await import('../src/server/household.ts')

describe('Geteilter Text, der das Handy lahmlegen soll', () => {
  const n = 40_000
  it.each([['leere Zeilen', '\n'.repeat(n)], ['Leerzeichen', `Bring ${' '.repeat(n)}x`], ['Bitten', `kannst du ${'noch '.repeat(n)}`], ['Uhrzeiten', '[30.12.26, 18:02:11] '.repeat(n / 10)], ['Mengen', `Rezept: x\n${'1 min '.repeat(n)}\nZutaten:\nMehl`], ['Kommas', '1,'.repeat(n)], ['Punkte', `wir brauchen ${'?!. '.repeat(n)}`], ['Sterne', '*'.repeat(n)]])('%s', (_name, text) => {
    const t = performance.now(); parseImport(text, { today: '2026-12-30' }); expect(performance.now() - t).toBeLessThan(1500)
  })
  it.each([['Tag und Leerraum', `Mo: a${' '.repeat(n)}x\nDi: y`], ['Tag und Tabs', `Mo: a${'\t '.repeat(n / 2)}x\nDi: y`], ['Tag und Striche', `Mo: a${'- '.repeat(n / 2)}x\nDi: y`], ['Klammern auf', `a ${'('.repeat(n)}x`], ['Doppelpunkte', `a${':'.repeat(n)}x`], ['Kommas', 'a,'.repeat(n / 2)], ['Nachrichten', '30.12.26, 18:02 - a'.repeat(n)], ['Leerraum im Rezept', `Rezept: x\nA${' '.repeat(n)}B\nZutaten:\nMehl`], ['JSON-Tiefe', '['.repeat(n / 2) + ']'.repeat(n / 2)], ['JSON-Kette', `${'[{"a":'.repeat(5000)}[]${'}]'.repeat(5000)}`]])('%s', (_name, text) => {
    const t = performance.now(); parseImport(text, { today: '2026-12-30' }); expect(performance.now() - t).toBeLessThan(1500)
  })
  it('ein PDF aus lauter Schnipseln', () => { const t = performance.now(); pageText(Array.from({ length: 20_000 }, (_, i) => ({ str: 'x', x: (i * 37) % 600, y: (i * 91) % 800, width: 3, size: 8 }))); expect(performance.now() - t).toBeLessThan(1500) })
})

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
  it('Einstellungen je Artikel: zwei ändern zugleich, „Zurück“ trifft nur das eigene, und endlos viele gehen nicht', () => {
    const set = (patch: object) => write(admin, patch, 'app', 'setting'), now = () => JSON.parse((sql.exec("select data from records where type = 'setting' and id = 'app'").one() as { data: string }).data) as object
    expect([set({ 'have:Zwiebeln': '2027-01-07' }), set({ 'have:Möhren': '2027-01-07' })]).toEqual([undefined, undefined]); const { seq } = sql.exec('select max(seq) as seq from changes').one() as { seq: number }
    expect(home.undo(admin, seq - 1)).toBe(true); expect(now()).toEqual({ name: 'Test', 'have:Möhren': '2027-01-07' })
    let last: string | undefined; for (let i = 0; i < 10 && !last; i++) last = set(Object.fromEntries(Array.from({ length: 400 }, (_, k) => [`have:${i}-${k}`, 'x']))); expect(last).toBe('zu viele Einstellungen')
    expect(set({ 'have:Möhren': null })).toBeUndefined()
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

describe('Fotos', () => {
  const sql = memory(), who = { id: 'chef', name: 'Chef' }, bytes = (n: number) => new Uint8Array([n]).buffer
  const home = new Household({ storage: { sql, transactionSync: (f: () => unknown) => f() }, getWebSockets: () => [], setWebSocketAutoResponse: () => {} } as never, {} as never)
  home.found('Test', null, who)
  const id = (n: number) => `bild-${String(n).padStart(6, '0')}`, put = (n: number, b = n) => home.putImage({ id: `p${n % 9}`, name: 'x' }, id(n), 'image/jpeg', bytes(b % 250))
  let op = 0
  const use = (recipe: string, imageUrl: string) => home.change(who, { opId: `foto-${++op}`, label: 'x', records: [{ type: 'recipe', id: recipe, patch: { title: 'x', imageUrl } }] } as never, 100)
  it('ein Bild bleibt, wie es ist: niemand tauscht es unbemerkt aus', () => {
    expect(put(1, 1)).toBe(true); expect(put(1, 2)).toBe(true); expect(new Uint8Array(home.getImage(id(1))!.bytes)[0]).toBe(1)
  })
  it('ist es voll, gehen Fotos, die kein Rezept und kein Verlauf mehr kennt. Benutzte bleiben', () => {
    use('r1', `/api/bild/${id(1)}`); put(2); use('r2', `/api/bild/${id(2)}`); use('r2', 'https://example.org/x.jpg') // 2 steht nur noch im Verlauf
    for (let n = 3; n <= 500; n++) if (!put(n)) throw new Error(`Bild ${n} abgelehnt`)
    expect(put(501)).toBe(true); expect([1, 2, 3, 400, 495, 500, 501].map((n) => Boolean(home.getImage(id(n))))).toEqual([true, true, false, false, false, true, true]) // 496 bis 500: die letzten könnten gerade erst hochgeladen sein
  })
})
