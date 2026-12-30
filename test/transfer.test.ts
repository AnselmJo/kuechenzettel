import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startFakeBring, type FakeBring } from '../scripts/bring-attrappe.ts'
import { Bring, BringError, missingAfterSend, type BringSession } from '../src/bring/client.ts'
import { deeplink, importPage, officialLine } from '../src/bring/official.ts'
import { buildDemand, type Need } from '../src/core/demand.ts'
import { parseImport, parseList } from '../src/core/import.ts'
import { reconcile, type Written } from '../src/core/reconcile.ts'
import type { BringChange } from '../src/core/types.ts'
import { catalog } from './helpers.ts'

let fake: FakeBring
let bring: Bring
let saved: BringSession[]
const LIST = 'liste-1'
const add = (itemId: string, spec = '', uuid = `id-${itemId}`): BringChange => ({ itemId, spec, uuid, operation: 'TO_PURCHASE' })

beforeAll(async () => { fake = await startFakeBring() })
afterAll(() => fake.close())
beforeEach(async () => {
  fake.latency = 0; fake.fail = undefined
  for (const l of fake.lists.values()) { l.purchase = []; l.recently = [] }
  saved = []
  bring = new Bring({ baseUrl: fake.url, onSession: (s) => { saved.push(s) }, wait: async () => {} })
  await bring.login('test@example.org', 'geheim')
  fake.log.length = 0
})

describe('Anmelden', () => {
  it('falsches Passwort wird klar gemeldet', async () => {
    await expect(new Bring({ baseUrl: fake.url }).login('test@example.org', 'falsch')).rejects.toMatchObject({ kind: 'login', message: 'E-Mail oder Passwort stimmt nicht.' })
  })
  it('ohne Kennung oder Schlüssel in der Antwort wird niemand angemeldet, sonst teilten sich alle ein Konto', async () => {
    for (const answer of [{ access_token: 'a', refresh_token: 'b', expires_in: 1 }, { uuid: 'user-1', expires_in: 1 }, { uuid: '', access_token: 'a', refresh_token: 'b' }]) await expect(new Bring({ fetch: async () => Response.json(answer) }).login('test@example.org', 'geheim')).rejects.toMatchObject({ kind: 'format' })
  })
  it('das Passwort folgt keiner Weiterleitung', async () => {
    const asked: string[] = []
    const http = (async (url: string, init: RequestInit) => { asked.push(`${url} ${init.redirect}`); return new Response(null, { status: 307, headers: { location: 'https://woanders.example/' } }) }) as unknown as typeof fetch
    await expect(new Bring({ fetch: http }).login('test@example.org', 'geheim')).rejects.toMatchObject({ kind: 'busy' })
    expect(asked).toEqual(['https://api.getbring.com/rest/v2/bringauth manual'])
  })
  it('Listen und Mitglieder kommen aus Bring!', async () => {
    expect((await bring.lists()).map((l) => l.name)).toEqual(['Zuhause', 'Drogerie', 'Küchenzettel-Test'])
    expect((await bring.members(LIST)).map((m) => m.name)).toEqual(['Alex', 'Kim'])
  })
  it('abgelaufener Zugang wird unbemerkt erneuert und gespeichert', async () => {
    fake.expireTokens()
    await bring.send(LIST, [add('Milch')])
    expect(fake.lists.get(LIST)!.purchase).toHaveLength(1)
    expect(saved).toHaveLength(2)
    expect(saved[1]!.refreshToken).not.toBe(saved[0]!.refreshToken)
  })
  it('zehn gleichzeitige Anfragen erneuern nur einmal', async () => {
    fake.expireTokens()
    await Promise.all(Array.from({ length: 10 }, () => bring.read(LIST)))
    expect(fake.log.filter((l) => l.path === '/v2/bringauth/token')).toHaveLength(1)
  })
  it('erneuert schon vor dem Ablauf', async () => {
    const early = new Bring({ baseUrl: fake.url }, { ...bring.session!, expiresAt: Date.now() + 1000 })
    await early.read(LIST)
    expect(fake.log[0]!.path).toBe('/v2/bringauth/token')
  })
  it('ganz abgelaufen: verständliche Meldung statt stiller Verlust', async () => {
    fake.killRefresh()
    await expect(bring.send(LIST, [add('Milch')])).rejects.toMatchObject({ kind: 'expired', message: 'Bitte neu mit Bring! verbinden.' })
    expect(fake.lists.get(LIST)!.purchase).toEqual([])
  })
})

describe('Senden', () => {
  it('Sonderzeichen kommen unverändert an', async () => {
    const tricky = [add('Salz & Pfeffer', '1+1 Pck. · 50 % mehr'), add('Crème fraîche', '½ Becher "light"'), add('Käse #2', 'a=b&c=d; <b>ä</b> \\ / 🧀')]
    await bring.send(LIST, tricky)
    const state = await bring.read(LIST)
    expect(state.purchase.map((i) => [i.itemId, i.specification])).toEqual(tricky.map((t) => [t.itemId, t.spec]))
    expect(missingAfterSend(state, tricky)).toEqual([])
  })
  it('100 Artikel in einer einzigen Anfrage, 250 in dreien', async () => {
    expect(await bring.send(LIST, Array.from({ length: 100 }, (_, i) => add(`A${i}`)))).toBe(1)
    expect(await bring.send(LIST, Array.from({ length: 250 }, (_, i) => add(`B${i}`)))).toBe(3)
    expect(fake.lists.get(LIST)!.purchase).toHaveLength(350)
  })
  it('Störung vor dem Speichern: neuer Versuch, nichts doppelt', async () => {
    fake.fail = { status: 503, times: 2 }
    await bring.send(LIST, [add('Milch', '2 l'), add('Brot')])
    expect(fake.lists.get(LIST)!.purchase).toHaveLength(2)
  })
  it('Störung nach dem Speichern: neuer Versuch, nichts doppelt', async () => {
    fake.fail = { status: 502, times: 1, afterApply: true }
    await bring.send(LIST, [add('Milch', '2 l'), add('Brot')])
    expect(fake.log.filter((l) => l.method === 'PUT')).toHaveLength(2)
    expect(fake.lists.get(LIST)!.purchase.map((i) => i.itemId)).toEqual(['Milch', 'Brot'])
  })
  it('dauerhafte Störung wird gemeldet, nicht verschwiegen', async () => {
    fake.fail = { status: 503, times: 99 }
    await expect(bring.send(LIST, [add('Milch')])).rejects.toMatchObject({ kind: 'busy' })
  })
  it('keine Antwort: bricht nach der Wartezeit ab', async () => {
    fake.latency = 400
    const slow = new Bring({ baseUrl: fake.url, timeoutMs: 50, wait: async () => {} }, bring.session)
    await expect(slow.read(LIST)).rejects.toBeInstanceOf(BringError)
  })
  it('Abgelehntes wird nicht wiederholt', async () => {
    await expect(bring.send('gibt-es-nicht', [add('Milch')])).rejects.toMatchObject({ kind: 'rejected', status: 404 })
    expect(fake.log).toHaveLength(1)
  })
})

describe('von der KI-Antwort bis zur Liste und zurück', () => {
  it('einfügen, zusammenfassen, senden, rückgängig', async () => {
    fake.lists.get(LIST)!.purchase = [{ uuid: 'alt', itemId: 'Rahm', specification: 'zum Schlagen' }]
    const r = parseImport('Hier deine Liste:\n- 500 g Mehl\n- Sahne (laktosefrei), 2 Becher\n- 250 g Mehl\n- 6 Eier', { today: '2026-12-29' })
    if (r.kind !== 'list') throw new Error(r.kind)
    const needs = buildDemand({ sources: [{ id: 'import', ingredients: r.lists[0]!.items }], catalog })
    const before = await bring.read(LIST)
    const plan = reconcile({ needs, purchase: before.purchase })
    await bring.send(LIST, plan.changes)
    const after = await bring.read(LIST)
    expect(after.purchase.map((i) => `${catalog.label(i.itemId)}: ${i.specification}`).sort()).toEqual(['Eier: 6', 'Mehl: 750 g', 'Sahne: zum Schlagen + 2 Becher · laktosefrei'])
    expect(missingAfterSend(after, plan.changes)).toEqual([])
    await bring.send(LIST, plan.undo)
    expect((await bring.read(LIST)).purchase).toEqual(before.purchase)
  })
  it('Liste leeren und zurückholen', async () => {
    await bring.send(LIST, [add('Milch', '2 l'), add('Brot')])
    const { purchase } = await bring.read(LIST)
    await bring.send(LIST, purchase.map((i) => ({ itemId: i.itemId, spec: i.specification, uuid: i.uuid!, operation: 'REMOVE' as const })))
    expect((await bring.read(LIST)).purchase).toEqual([])
    await bring.send(LIST, purchase.map((i) => ({ itemId: i.itemId, spec: i.specification, uuid: i.uuid!, operation: 'TO_PURCHASE' as const })))
    expect((await bring.read(LIST)).purchase).toEqual(purchase)
  })
  it('auf eine andere Liste verschieben', async () => {
    await bring.send(LIST, [add('Zahnpasta', 'sensitiv')])
    await bring.send('liste-2', [add('Zahnpasta', 'sensitiv', 'neu')])
    await bring.send(LIST, [{ ...add('Zahnpasta'), operation: 'REMOVE' }])
    expect([fake.lists.get(LIST)!.purchase.length, fake.lists.get('liste-2')!.purchase.length]).toEqual([0, 1])
  })
})

// Beides im Vorabtest vom 29.12.2026 am echten Konto beobachtet
describe('Eigenheiten von Bring!', () => {
  const need = (dish: string, line: string) => buildDemand({ sources: [{ id: dish, dish, ingredients: parseList(line)[0]!.items }], catalog })
  const run = async (needs: Need[], written: Written[] = []) => { const plan = reconcile({ needs, purchase: (await bring.read(LIST)).purchase, written }); await bring.send(LIST, plan.changes); return plan }
  const specs = async () => (await bring.read(LIST)).purchase.map((i) => i.specification)

  it('zwei Kacheln mit demselben Artikel: die eigene wächst, die fremde bleibt', async () => {
    const first = await run(need('Dal', 'Milch | 1 l'))
    fake.lists.get(LIST)!.purchase.unshift({ uuid: 'fremd', itemId: 'Milch', specification: 'für Oma' })
    const second = await run(need('Pudding', 'Milch | 500 ml'), first.written)
    expect(await specs()).toEqual(['für Oma', '1½ l · Dal, Pudding'])
    expect([second.added, second.updated]).toEqual([0, 1])
  })
  it('zu langer eigener Untertitel wird so gekürzt, dass die Kachel erkannt bleibt', async () => {
    const long = need('Dal', `Milch | 1 l, ${'laktosefrei und regional '.repeat(12)}`)
    const { written } = await run(long)
    expect((await specs())[0]).toBe(written[0]!.spec)
    await run(need('Pudding', 'Milch | 500 ml'), written)
    expect(await specs()).toHaveLength(1)
    expect((await specs())[0]).toMatch(/^1½ l/)
  })
  it('langer fremder Text: unsere Menge bekommt eine eigene Kachel, statt abgeschnitten zu werden', async () => {
    const theirs = 'x'.repeat(188)
    fake.lists.get(LIST)!.purchase = [{ uuid: 'fremd', itemId: 'Milch', specification: theirs }]
    const { written, undo } = await run(need('Dal', 'Milch | 1 l'))
    expect(await specs()).toEqual([theirs, '1 l · Dal'])
    await run(need('Pudding', 'Milch | 1 l'), written)
    expect(await specs()).toEqual([theirs, '2 l · Dal, Pudding'])
    await bring.send(LIST, undo)
    expect(await specs()).toEqual([theirs])
  })
  it('Fertiggerichte und Sammelbegriffe treffen ihr Symbol', () => expect(['Obst & Gemüse', 'Thai Essen', 'Sämereien'].map((n) => catalog.find(n).itemId)).toEqual(['Früchte & Gemüse', 'Thai To Go', 'Samen']))
})

describe('Personen und Aktivitäten aus Bring!', () => {
  it('liest gebündelte Änderungen und kennt die Adresse des Profilbilds', async () => {
    fake.lists.get(LIST)!.activity = [{ type: 'LIST_ITEMS_ADDED', content: { uuid: 'x', sessionDate: '2026-12-29T10:00:00Z', publicUserUuid: 'pub-2', items: [{ itemId: 'Rahm', specification: '' }, { itemId: 'Eier', specification: '6' }] } }]
    expect(await bring.activity(LIST)).toEqual([{ type: 'added', by: 'pub-2', at: Date.parse('2026-12-29T10:00:00Z'), items: [{ itemId: 'Rahm', specification: '' }, { itemId: 'Eier', specification: '6' }] }])
    expect(bring.photo('pub-2')).toMatch(/\/v2\/bringusers\/profilepictures\/pub-2$/)
  })
})

describe('offizieller Weg als Ersatz', () => {
  it('schreibt Zeilen, die Bring! sicher lesen kann', () => {
    expect(officialLine('Pfeffer', '1¼ TL')).toBe('1,25 TL Pfeffer')
    expect(officialLine('Hackfleisch', '500 g · gemischt · Lasagne')).toBe('500 g Hackfleisch, gemischt, Lasagne')
    expect(officialLine('Muskat', '2 Prisen')).toBe('Muskat, 2 Prisen')
    expect(officialLine('Zwiebeln', '2 + 1 rot')).toBe('Zwiebeln, 2 + 1 rot')
    expect(officialLine('Butter', '')).toBe('Butter')
    expect(officialLine('Knoblauch', '3 Zehen')).toBe('Knoblauch, 3 Zehen')
    expect(officialLine('Kartoffeln', '1,5 kg')).toBe('1,5 kg Kartoffeln')
  })
  it('Seite ist gegen eingeschleusten Code sicher', () => {
    const html = importPage('Woche <1>', [{ name: '</script><img src=x onerror=alert(1)>', spec: '' }], 'https://x.example/t/abc')
    expect(html.match(/<\/script>/g)).toHaveLength(1)
    expect(html).not.toContain('<img')
    expect(deeplink('https://x.example/t/a?b=1')).toContain('url=https%3A%2F%2Fx.example%2Ft%2Fa%3Fb%3D1')
  })
})
