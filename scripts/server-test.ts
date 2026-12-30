// Prüft den echten Server (workerd, wie bei Cloudflare) gegen die Bring!-Attrappe.
//   npm run test:server
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { mkdtempSync, rmSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startFakeBring } from './bring-attrappe.ts'
import { createCatalog } from '../src/bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../src/bring/catalog-fallback.ts'
import { buildDemand, type Need } from '../src/core/demand.ts'
import { parseList } from '../src/core/import.ts'
import { bundle, type HistoryRow } from '../src/core/bundles.ts'
import type { ListPart } from '../src/core/lists.ts'
import type { Member, RecordRow, ServerMessage } from '../src/core/sync.ts'

const PORT = 8799, BASE = `http://127.0.0.1:${PORT}`, CODE = 'haus-code-im-test'
const catalog = createCatalog(FALLBACK_ARTICLES)
const fake = await startFakeBring()
if (!existsSync('dist')) { mkdirSync('dist'); writeFileSync('dist/index.html', '<!doctype html><title>Küchenzettel</title>') }
const state = mkdtempSync(join(tmpdir(), 'kz-'))
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)))
const wrangler = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--ip', '127.0.0.1', '--persist-to', state, '--var', `BRING_URL:${fake.url}`, '--var', 'SECRET:nur-fuer-tests-0123456789-0123456789', '--var', `HAUSCODE:${CODE}`, '--log-level', 'warn', '--show-interactive-dev-session=false'], { env: { ...env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
let output = ''
wrangler.stdout.on('data', (d) => (output += d)); wrangler.stderr.on('data', (d) => (output += d))
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const stop = async () => { try { process.kill(-wrangler.pid!, 'SIGTERM') } catch { /* schon aus */ } await fake.close(); rmSync(state, { recursive: true, force: true }) }

let passed = 0
const step = async (name: string, work: () => Promise<void>) => {
  try { await work(); passed++; console.log(`  ✓ ${name}`) } catch (error) { console.error(`  ✗ ${name}\n`, error, '\n', output.slice(-1500)); await stop(); process.exit(1) }
}

let phones = 0
class Phone {
  ip = `198.51.100.${++phones}` // jedes hat seinen Anschluss, sonst greift die Bremse
  cookie = ''
  home = ''
  ws: WebSocket | undefined
  inbox: ServerMessage[] = []
  records = new Map<string, RecordRow>()
  async call<T = Record<string, unknown>>(method: string, path: string, data?: unknown): Promise<{ status: number; data: T }> {
    const url = `${BASE}${path}${this.home ? `${path.includes('?') ? '&' : '?'}h=${encodeURIComponent(this.home)}` : ''}`
    const res = await fetch(url, { method, headers: { origin: BASE, 'cf-connecting-ip': this.ip, ...(this.cookie && { cookie: this.cookie }), ...(data !== undefined && { 'content-type': 'application/json' }) }, ...(data !== undefined && { body: JSON.stringify(data) }) })
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return { status: res.status, data: (await res.json()) as T }
  }
  async connect(since = 0) {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/live?since=${since}&h=${encodeURIComponent(this.home)}`, { headers: { cookie: this.cookie, origin: BASE } } as never)
    this.ws.onmessage = (e) => { const m = JSON.parse(String(e.data)) as ServerMessage; this.inbox.push(m); if (m.t === 'state' || m.t === 'changed') for (const r of m.records) this.records.set(`${r.type}/${r.id}`, r) }
    await new Promise((ok, bad) => { this.ws!.onopen = ok; this.ws!.onerror = bad })
    await this.until(() => this.inbox.some((m) => m.t === 'state'))
  }
  async until(test: () => boolean) { const t = Date.now(); while (!test()) { if (Date.now() - t > 4000) throw new Error('Warten vergeblich'); await sleep(3) } }
  do(label: string, type: string, id: string, patch: Record<string, unknown> | null, opId: string = crypto.randomUUID()) { this.ws!.send(JSON.stringify({ t: 'do', change: { opId, label, records: [{ type, id, patch }] } })) }
  at(key: string) { return this.records.get(key)?.data }
}
const needsFrom = (text: string, id: string, dish?: string): Need[] => buildDemand({ sources: [{ id, ...(dish && { dish }), ingredients: parseList(text)[0]!.items }], catalog })
const onList = (id = 'liste-1') => fake.lists.get(id)!.purchase.map((i) => `${i.itemId}: ${i.specification}`).sort()

for (let i = 0; ; i++) { try { await fetch(`${BASE}/api/ich`); break } catch { if (i > 150) { console.error(output); await stop(); process.exit(1) } await sleep(200) } }
console.log('\nServer-Test\n')
const a = new Phone(), b = new Phone(), g = new Phone()

await step('ohne Anmeldung kein Zugriff, gefälschtes Cookie nützt nichts', async () => {
  assert.equal((await a.call('GET', '/api/ich')).status, 401)
  a.cookie = '__Host-kz=bring:user-1~abc.xyz'
  assert.equal((await a.call('GET', '/api/ich')).status, 401)
  a.cookie = ''
})
// Wie von draußen: fremder Name, eigene Kopfzeilen. fetch() ließe das nicht zu
const outside = (method: string, path: string, headers: Record<string, string>, body = '') => new Promise<{ status: number; to: string | undefined; csp: string }>((done, fail) => { const r = request({ host: '127.0.0.1', port: PORT, method, path, headers: { ...headers, ...(body && { 'content-length': String(Buffer.byteLength(body)) }) } }, (res) => { res.resume(); done({ status: res.statusCode!, to: res.headers.location, csp: String(res.headers['content-security-policy'] ?? '') }) }); r.on('error', fail); r.end(body) })
await step('die Seite selbst trägt die strenge Inhaltsregel, Teilen von fremden Seiten fragt erst', async () => {
  const page = await outside('GET', '/', {})
  assert.equal(page.status, 200); assert.match(page.csp, /script-src 'self'/)
  const inside = await outside('GET', '/einladung', {}); assert.equal(inside.status, 200); assert.match(inside.csp, /script-src 'self'/)
  for (const path of ['/assets/gibtsnicht.js', '/gibtsnicht.png', '/.env', '/wrangler.jsonc']) assert.equal((await outside('GET', path, {})).status, 404, path) // nie die App an der https-Prüfung vorbei
  assert.equal((await outside('GET', '/teilen?text=x', { 'sec-fetch-site': 'none' })).status, 200)
  for (const from of ['cross-site', 'same-site', '']) assert.equal((await outside('GET', '/teilen?text=x', from ? { 'sec-fetch-site': from } : {})).to, '/teilen?text=x&fragen=1')
  assert.equal((await outside('GET', '/teilen?text=x&fragen=1', { 'sec-fetch-site': 'cross-site' })).status, 200)
})
await step('Tür: ohne Hauscode oder Einladung wird Bring! gar nicht erst gefragt', async () => {
  const asked = fake.log.length
  for (const code of [undefined, '', 'geraten', 42, { a: 1 }]) assert.equal((await a.call('POST', '/api/anmelden', { email: 'test@example.org', password: 'geheim', code })).status, 403)
  assert.equal(fake.log.length, asked)
})
await step('Anfragen von fremden Webseiten werden abgewiesen', async () => {
  for (const origin of ['https://boese.example', undefined]) assert.equal((await fetch(`${BASE}/api/anmelden`, { method: 'POST', headers: { ...(origin && { origin }), 'content-type': 'text/plain' }, body: JSON.stringify({ email: 'test@example.org', password: 'geheim', code: CODE }) })).status, 403)
})
await step('Anmelden mit Bring!-Zugang, falsches Passwort wird abgewiesen', async () => {
  assert.equal((await a.call('POST', '/api/anmelden', { email: 'test@example.org', password: 'falsch', code: CODE })).status, 401)
  const { data } = await a.call<{ name: string; lists: { name: string }[]; found: unknown[] }>('POST', '/api/anmelden', { email: 'test@example.org', password: 'geheim', code: CODE })
  assert.deepEqual([data.name, data.lists.map((l) => l.name), data.found], ['Alex', ['Zuhause', 'Drogerie', 'Küchenzettel-Test'], []])
})
await step('Haushalt gründen geht nur mit Hauscode', async () => {
  for (const code of [undefined, 'geraten']) assert.equal((await a.call('POST', '/api/haushalt', { name: 'Fremd', listUuid: 'liste-1', code })).status, 403)
  const { data } = await a.call<{ household: string }>('POST', '/api/haushalt', { name: 'Unser Zuhause', listUuid: 'liste-1', code: CODE })
  a.home = data.household
  await a.connect()
  assert.equal((a.inbox[0] as { name: string }).name, 'Unser Zuhause')
})
await step('Rezept holen: Adressen im Heimnetz sind gesperrt', async () => {
  for (const url of ['http://192.168.178.1/', 'http://localhost:8787/', 'http://fritz.box/', 'http://[::1]/', 'file:///etc/passwd', 'http://example.org:22/', 'http://nutzer:pw@example.org/', 'http://2130706433/']) assert.equal((await a.call('GET', `/api/rezept?url=${encodeURIComponent(url)}`)).status, 400, url)
})
await step('zweite Person findet den Haushalt über die gemeinsame Bring!-Liste', async () => {
  const { data } = await b.call<{ found: { key: string; name: string }[] }>('POST', '/api/anmelden', { email: 'zwei@example.org', password: 'geheim', code: CODE })
  assert.equal(data.found[0]!.name, 'Unser Zuhause')
  b.home = (await b.call<{ household: string }>('POST', '/api/beitreten', { household: data.found[0]!.key })).data.household
  await b.connect()
  await a.until(() => a.inbox.some((m) => m.t === 'members' && m.members.length === 2))
})
await step('Gast kommt per Einladungslink, ohne Bring!-Konto', async () => {
  const { data } = await a.call<{ url: string }>('POST', '/api/einladung', {})
  const invite = data.url.split('#')[1]!
  assert.equal((await g.call('POST', '/api/einladung/ansehen', { invite })).data.name, 'Unser Zuhause')
  assert.equal((await g.call('POST', '/api/einladung/ansehen', { invite: `${invite}x` })).status, 404)
  g.home = (await g.call<{ household: string }>('POST', '/api/gast', { name: 'Oma', invite })).data.household
  await g.connect()
})
const live: number[] = []
await step('Änderung erscheint sofort auf dem anderen Handy', async () => {
  for (let i = 0; i < 20; i++) {
    const t = performance.now()
    a.do('Lasagne geplant', 'plan', `p${i}`, { title: 'Lasagne', date: '2026-12-30' })
    await b.until(() => Boolean(b.at(`plan/p${i}`)))
    live.push(performance.now() - t)
  }
})
await step('gleichzeitige Änderungen an verschiedenen Feldern bleiben beide erhalten', async () => {
  a.do('Portionen geändert', 'plan', 'p0', { servings: 6 }); b.do('Koch gewählt', 'plan', 'p0', { cook: 'Kim' })
  await a.until(() => a.at('plan/p0')?.servings === 6 && a.at('plan/p0')?.cook === 'Kim')
})
await step('dieselbe Änderung doppelt geschickt zählt einmal', async () => {
  a.do('Notiz', 'plan', 'p1', { note: 'x' }, 'op-1'); a.do('Notiz', 'plan', 'p1', { note: 'x' }, 'op-1')
  await sleep(100)
  assert.equal(b.inbox.filter((m) => m.t === 'changed' && m.opId === 'op-1').length, 1)
  assert.equal(a.inbox.filter((m) => m.t === 'ok' && m.opId === 'op-1').length, 2) // beide Male bestätigt, sonst schickt das Handy ewig weiter
})
await step('Rückgängig lässt spätere Änderungen anderer stehen', async () => {
  const seq = (b.inbox.find((m) => m.t === 'changed' && m.row.label === 'Portionen geändert') as { seq: number }).seq
  b.do('Notiz', 'plan', 'p0', { note: 'mit Salat' })
  b.ws!.send(JSON.stringify({ t: 'undo', seq }))
  await a.until(() => a.at('plan/p0')?.servings === undefined && a.at('plan/p0')?.note === 'mit Salat')
  assert.equal(a.at('plan/p0')?.cook, 'Kim')
})
await step('nach Funkloch: nur Verpasstes wird nachgeladen', async () => {
  const last = Math.max(...[...b.records.values()].map((r) => r.version))
  b.ws!.close(); b.inbox = []
  a.do('Curry geplant', 'plan', 'neu', { title: 'Curry' })
  await a.until(() => Boolean(a.at('plan/neu')))
  await b.connect(last)
  assert.deepEqual((b.inbox[0] as { records: RecordRow[] }).records.map((r) => r.id), ['neu'])
})

const ledger = (p: Phone) => p.records.get('sent/liste-1')?.version ?? 0
const send = (p: Phone, needs: Need[], more: object = {}) => p.call<{ added: number; updated: number; seq: number; kind?: string }>('POST', '/api/bring/senden', { sendId: crypto.randomUUID(), listUuid: 'liste-1', needs, removed: [], ledger: ledger(p), showDishes: true, ...more })
let firstSend = ''
await step('Zutaten an Bring! senden, fremder Eintrag bleibt stehen', async () => {
  fake.lists.get('liste-1')!.purchase = [{ uuid: 'x', itemId: 'Rahm', specification: 'zum Schlagen' }]
  firstSend = crypto.randomUUID()
  const r = await send(a, needsFrom('200 ml Sahne\n500 g Hackfleisch\n2 Zwiebeln', 'p0', 'Lasagne'), { sendId: firstSend })
  assert.deepEqual([r.status, r.data.added, r.data.updated], [200, 2, 1])
  assert.deepEqual(onList(), ['Hackfleisch: 500 g · Lasagne', 'Rahm: zum Schlagen + 200 ml', 'Zwiebeln: 2 · Lasagne'])
  await b.until(() => ledger(b) > 0)
})
await step('derselbe Tipp doppelt (Netzfehler) schickt nichts doppelt', async () => {
  const before = onList()
  await send(a, needsFrom('200 ml Sahne', 'p0'), { sendId: firstSend })
  assert.deepEqual(onList(), before)
})
await step('zwei Handys senden gleichzeitig: eins gewinnt, das andere rechnet neu', async () => {
  await a.until(() => ledger(a) === ledger(b))
  const [x, y] = await Promise.all([send(a, needsFrom('6 Eier', 'p2')), send(b, needsFrom('6 Eier', 'p2'))])
  assert.deepEqual([x.status, y.status].sort(), [200, 412])
  assert.equal(onList().filter((l) => l.startsWith('Eier')).join(), 'Eier: 6')
})
await step('Übergabe zurücknehmen stellt die Liste wieder her', async () => {
  await a.until(() => ledger(a) === ledger(b))
  const before = onList(), sendId = crypto.randomUUID()
  await send(b, needsFrom('1 Bund Petersilie\n3 Zwiebeln', 'p3', 'Suppe'), { sendId })
  assert.notDeepEqual(onList(), before)
  assert.equal((await b.call('POST', '/api/bring/zuruecknehmen', { listUuid: 'liste-1', sendId })).status, 200)
  assert.deepEqual(onList(), before)
})
const hand = (p: Phone, parts: ListPart[], label = 'Von Hand', opId: string = crypto.randomUUID()) => p.call<{ seq: number; kind?: string }>('POST', '/api/bring/aendern', { opId, label, items: ['Milch'], parts })
const milk = { uuid: 'm1', itemId: 'Milch', specification: '1 l' }
await step('Von Hand abhaken, doppelt geschickt zählt einmal, zurück stellt es wieder her', async () => {
  fake.lists.get('liste-1')!.purchase.push({ ...milk })
  const before = onList(), opId = crypto.randomUUID(), parts: ListPart[] = [{ listUuid: 'liste-1', changes: [{ itemId: 'Milch', spec: '1 l', uuid: 'm1', operation: 'TO_RECENTLY' }] }]
  const r = await hand(a, parts, 'Milch abgehakt', opId)
  assert.equal(r.status, 200); assert.equal(onList().some((l) => l.startsWith('Milch')), false)
  assert.equal((await hand(a, parts, 'Milch abgehakt', opId)).data.seq, r.data.seq)
  await b.until(() => b.inbox.some((m) => m.t === 'changed' && m.row.area === 'list' && m.lists.includes('liste-1')))
  assert.equal((await b.call('POST', '/api/bring/aendern/zurueck', { seq: r.data.seq })).status, 200)
  assert.deepEqual(onList(), before)
  assert.equal((await b.call('POST', '/api/bring/aendern/zurueck', { seq: r.data.seq })).status, 502)
})
await step('Verschieben: inzwischen Abgehaktes kommt nicht wieder, halbe Verschiebungen gibt es nicht', async () => {
  const move: ListPart[] = [{ listUuid: 'liste-1', changes: [{ itemId: 'Milch', spec: '1 l', uuid: 'm1', operation: 'REMOVE' }] }, { listUuid: 'liste-2', changes: [{ itemId: 'Milch', spec: '1 l', uuid: 'm2', operation: 'TO_PURCHASE' }, { itemId: 'Milch', spec: '', uuid: 'm2', operation: 'ATTRIBUTE_UPDATE', marks: ['urgent'] }] }]
  assert.equal((await hand(a, move)).status, 200)
  assert.deepEqual([onList('liste-2'), fake.lists.get('liste-2')!.purchase[0]!.attributes?.[0]?.content.urgent, onList().some((l) => l.startsWith('Milch'))], [['Milch: 1 l'], true, false])
  assert.equal((await hand(a, move)).status, 410)
  assert.deepEqual(onList('liste-2'), ['Milch: 1 l'])
  for (const bad of [[{ listUuid: '../x', changes: [] }], [{ listUuid: 'liste-1', changes: [{ itemId: 'x', spec: '', operation: 'LOESCHEN' }] }], 'x']) assert.equal((await hand(a, bad as never)).status, 400)
  assert.equal((await hand(g, move)).status, 409)
})
await step('Verschieben, und Bring! lehnt nur die Markierung ab: Artikel steht einmal da, der Hinweis kommt', async () => {
  fake.noMarks = true
  const back: ListPart[] = [{ listUuid: 'liste-2', changes: [{ itemId: 'Milch', spec: '1 l', uuid: 'm2', operation: 'REMOVE' }] }, { listUuid: 'liste-1', changes: [{ itemId: 'Milch', spec: '1 l', uuid: 'm3', operation: 'TO_PURCHASE' }, { itemId: 'Milch', spec: '', uuid: 'm3', operation: 'ATTRIBUTE_UPDATE', marks: ['urgent'] }] }]
  const r = await hand(a, back)
  fake.noMarks = false
  assert.equal(r.status, 200); assert.match((r.data as { note?: string }).note ?? '', /Markierung/)
  assert.deepEqual([onList('liste-2'), onList().filter((l) => l.startsWith('Milch'))], [[], ['Milch: 1 l']])
})
await step('Markierungen gehen mit. Lehnt Bring! sie ab, ist trotzdem gesendet und es wird gesagt', async () => {
  await a.until(() => ledger(a) === ledger(b))
  const r = await send(a, needsFrom('1 Bier', 'import:m1').map((n) => ({ ...n, marks: ['discounted' as const] })))
  assert.equal(fake.lists.get('liste-1')!.purchase.find((i) => i.itemId === 'Bier')?.attributes?.[0]?.content.discounted, true); assert.equal((r.data as { note?: string }).note, undefined)
  await a.until(() => ledger(a) === r.data.seq)
  fake.noMarks = true
  const half = await send(a, needsFrom('1 Wein', 'import:m2').map((n) => ({ ...n, marks: ['urgent' as const] })))
  fake.noMarks = false
  assert.equal(half.status, 200); assert.match((half.data as { note?: string }).note ?? '', /Markierung/); assert.ok(onList().includes('Wein: 1'))
  await b.until(() => ledger(b) === half.data.seq)
  assert.equal((await send(a, needsFrom('1 Saft', 'import:m3').map((n) => ({ ...n, marks: ['egal'] }) as never))).status, 400)
})
await step('Bring!-Störung wird gemeldet und nichts als gesendet verbucht', async () => {
  await a.until(() => ledger(a) === ledger(b))
  const before = ledger(a)
  fake.fail = { status: 503, times: 99 }
  const r = await send(a, needsFrom('1 Brot', 'p4'))
  fake.fail = undefined
  assert.deepEqual([r.status, r.data.kind, ledger(a)], [502, 'busy', before])
})
await step('Gast ohne Bring! bekommt den offiziellen Weg', async () => {
  assert.equal((await send(g, needsFrom('1 Brot', 'p5'))).status, 409)
  const { data } = await g.call<{ url: string }>('POST', '/api/bring/offiziell', { title: 'Einkauf KW 53', needs: needsFrom('1 ¼ TL Pfeffer\n500 g Hackfleisch, gemischt', 'p5') })
  const page = new URL(data.url).searchParams.get('url')!
  const html = await (await fetch(page)).text()
  assert.match(html, /500 g Hackfleisch, gemischt/); assert.match(html, /1,25 TL Pfeffer/)
})
await step('Bild ablegen und abrufen, Fremde kommen nicht heran', async () => {
  const bytes = new Uint8Array(50_000).fill(7); bytes.set([...'RIFF....WEBP'].map((c) => c.charCodeAt(0)))
  const url = `${BASE}/api/bild/bild-0001?h=${encodeURIComponent(a.home)}`
  const put = (body: Uint8Array<ArrayBuffer>) => fetch(url, { method: 'PUT', headers: { origin: BASE, cookie: a.cookie, 'content-type': 'image/webp' }, body })
  assert.equal((await put(bytes)).status, 200)
  assert.equal((await put(new TextEncoder().encode('<svg onload=alert(1)>'))).status, 400)
  assert.equal((await put(new Uint8Array(300_001))).status, 400)
  assert.equal((await (await fetch(url, { headers: { cookie: b.cookie } })).arrayBuffer()).byteLength, 50_000)
  assert.equal((await fetch(url)).status, 401)
})
await step('Sicherung enthält alles, aber keine Bring!-Zugänge', async () => {
  const { data } = await a.call('GET', '/api/sicherung'), text = JSON.stringify(data)
  assert.match(text, /Curry/); assert.doesNotMatch(text, /a-user|r-[0-9a-f-]{36}|user-1|geheim/)
  const file = data as { records: { type: string; id: string; data: object }[] }
  assert.equal((await b.call('POST', '/api/sicherung', file)).status, 403)
  a.do('Curry weg', 'plan', 'neu', null)
  await a.until(() => a.records.get('plan/neu')?.deleted === true)
  assert.equal((await a.call('POST', '/api/sicherung', file)).status, 200)
  await a.until(() => a.at('plan/neu')?.title === 'Curry')
  assert.equal((await a.call('POST', '/api/sicherung', { ...file, records: [{ type: 'recipe', id: 'x', data: { title: 'x', url: 'javascript:alert(1)' } }] })).status, 400)
})
await step('unerlaubte Änderungen werden abgelehnt und nirgends gespeichert', async () => {
  const bad: [string, string, Record<string, unknown>][] = [['sent', 'liste-1', { rows: [] }], ['geheim', 'x', { a: 1 }], ['recipe', 'r1', { title: 'x', url: 'javascript:alert(1)' }], ['plan', 'p9', { title: 'x'.repeat(5000) }], ['plan', '../../x', { title: 'x' }], ['plan', 'p9', { rechte: 'owner' }]]
  for (const [i, [type, id, patch]] of bad.entries()) a.do('Unfug', type, id, patch, `bad-${i}`)
  await a.until(() => a.inbox.filter((m) => m.t === 'error' && m.opId?.startsWith('bad-')).length === bad.length)
  assert.equal(a.inbox.some((m) => m.t === 'changed' && m.row.label === 'Unfug'), false)
  const asked = fake.log.length
  assert.equal((await send(a, needsFrom('1 Brot', 'p5'), { listUuid: '../../bringusers/user-1' })).status, 400)
  assert.equal((await send(a, [{ itemId: 'x' }] as never)).status, 400)
  assert.equal((await send(a, needsFrom('1 Brot', 'p6'), { sendId: 'undo-1' })).status, 400)
  assert.equal((await a.call('GET', '/api/bring/liste?id=..%2F..%2Fbringusers')).status, 502)
  assert.equal(fake.log.length, asked)
})
await step('Antworten tragen Schutz-Kopfzeilen, das Cookie ist abgeschirmt', async () => {
  const res = await fetch(`${BASE}/api/ich`)
  assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'none'/); assert.equal(res.headers.get('cache-control'), 'no-store')
  const login = await fetch(`${BASE}/api/anmelden`, { method: 'POST', headers: { origin: BASE }, body: JSON.stringify({ email: 'test@example.org', password: 'geheim', code: CODE }) })
  for (const part of ['__Host-kz=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(login.headers.get('set-cookie')!.includes(part), part)
})
await step('Verlauf nennt Person, Bereich und Dinge, Profilbild kommt aus Bring!', async () => {
  const { data } = await a.call<HistoryRow[]>('GET', '/api/protokoll')
  const { members } = a.inbox.findLast((m) => m.t === 'members') as { members: Member[] }
  const send = data.find((r) => r.area === 'bring' && r.items.length > 0)!
  assert.deepEqual([data.filter((r) => r.send).length, data.some((r) => r.label.startsWith('Rückgängig')), data.some((r) => r.area === 'list' && r.undone)], [1, false, true]) // nur die letzte Übergabe lässt sich zurücknehmen
  assert.ok(members.some((m) => m.id === send.by))
  assert.match(members[0]!.photo ?? '', /profilepictures\/.+/)
  assert.ok(bundle(data).length < data.length)
})
await step('entferntes Mitglied verliert sofort den Zugriff', async () => {
  const members = (a.inbox.findLast((m) => m.t === 'members') as { members: { id: string; name: string }[] }).members
  assert.equal((await b.call('POST', '/api/mitglied/entfernen', { id: members.find((m) => m.name === 'Oma')!.id })).status, 403)
  assert.equal((await a.call('POST', '/api/mitglied/entfernen', { id: members.find((m) => m.name === 'Oma')!.id })).status, 200)
  assert.equal((await g.call('GET', '/api/protokoll')).status, 403)
})
await step('Entfernte kommen weder über alte Einladung noch über die Bring!-Liste zurück, nur neu eingeladen', async () => {
  const old = (await b.call<{ url: string }>('POST', '/api/einladung', {})).data.url.split('#')[1]!
  const kim = (a.inbox.findLast((m) => m.t === 'members') as { members: Member[] }).members.find((m) => m.name === 'Kim')!
  assert.equal((await a.call('POST', '/api/mitglied/entfernen', { id: kim.id })).status, 200)
  await b.until(() => b.inbox.some((m) => m.t === 'gone') && b.ws!.readyState >= 2)
  const seen = b.inbox.length
  a.do('Geheimes', 'plan', 'geheim', { title: 'Überraschung' })
  await a.until(() => Boolean(a.at('plan/geheim'))); await sleep(50)
  assert.equal(b.inbox.length, seen)
  assert.equal((await b.call('POST', '/api/beitreten', { invite: old })).status, 404)
  assert.equal((await b.call<{ kind: string }>('POST', '/api/beitreten', { household: a.home })).data.kind, 'removed')
  // Auch nicht mit einem zweiten Bring!-Konto auf derselben Liste, und die alte Anmeldung ist kein Türcode mehr
  const second = new Phone(); second.cookie = b.cookie
  assert.equal((await second.call('POST', '/api/anmelden', { email: 'drei@example.org', password: 'geheim' })).status, 403)
  assert.equal((await second.call('POST', '/api/anmelden', { email: 'drei@example.org', password: 'geheim', code: CODE })).status, 200)
  assert.equal((await second.call<{ kind: string }>('POST', '/api/beitreten', { household: a.home })).data.kind, 'removed')
  const fresh = (await a.call<{ url: string }>('POST', '/api/einladung', {})).data.url.split('#')[1]!
  assert.equal((await b.call('POST', '/api/beitreten', { invite: fresh })).status, 200)
  await a.call('POST', '/api/einladung/widerrufen', {})
  assert.equal((await g.call('POST', '/api/einladung/ansehen', { invite: fresh })).status, 404)
})
await step('mit Einladung und Bring!-Zugang direkt im Haushalt, ohne Hauscode', async () => {
  const invite = (await a.call<{ url: string }>('POST', '/api/einladung', {})).data.url.split('#')[1]!, c = new Phone()
  const { status, data } = await c.call<{ household: string }>('POST', '/api/anmelden', { email: 'zwei@example.org', password: 'geheim', invite })
  assert.deepEqual([status, data.household], [200, a.home])
})
await step('Handy verloren: überall abmelden trennt sofort alle Geräte', async () => {
  const c = new Phone()
  await c.call('POST', '/api/anmelden', { email: 'zwei@example.org', password: 'geheim', code: CODE }); c.home = a.home
  await c.connect()
  assert.equal((await b.call('POST', '/api/abmelden', { all: true })).status, 200)
  await c.until(() => c.inbox.some((m) => m.t === 'gone') && c.ws!.readyState >= 2)
  assert.equal((await c.call('GET', '/api/ich')).status, 401)
})
// Eine Verbindung, die von selbst merkt, ob sie noch lebt
const socket = (p: Phone) => new Promise<{ alive: () => boolean; last: () => unknown }>((ok) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/live?since=0&h=${encodeURIComponent(p.home)}`, { headers: { cookie: p.cookie, origin: BASE } } as never); let last: unknown; const it = { alive: () => ws.readyState === 1, last: () => last }; ws.onmessage = (e) => { last = JSON.parse(String(e.data)) }; ws.onopen = () => ok(it); ws.onerror = () => ok(it); ws.onclose = () => ok(it) })
const kimId = () => (a.inbox.findLast((m) => m.t === 'members') as { members: Member[] }).members.find((m) => m.name === 'Kim')!.id
const again = async () => { const c = new Phone(), invite = (await a.call<{ url: string }>('POST', '/api/einladung', {})).data.url.split('#')[1]!; await c.call('POST', '/api/anmelden', { email: 'zwei@example.org', password: 'geheim', invite }); c.home = a.home; return c }
await step('Abmelden trennt auch die zweite Verbindung derselben Anmeldung, andere Geräte bleiben', async () => {
  const c = await again(), d = await again(), [one, two, other] = await Promise.all([socket(c), socket(c), socket(d)])
  assert.deepEqual([one.alive(), two.alive(), other.alive()], [true, true, true])
  assert.equal((await c.call('POST', '/api/abmelden', {})).status, 200); await sleep(100)
  assert.deepEqual([one.alive(), two.alive(), other.alive()], [false, false, true])
})
await step('Wer sich beim Abmelden oder Entfernen dauernd neu verbindet, bleibt trotzdem draußen', async () => {
  for (const out of ['all', 'remove', 'all', 'remove']) {
    const c = await again(), thief = new Phone(); thief.cookie = c.cookie; thief.home = c.home
    await a.until(() => (a.inbox.findLast((m) => m.t === 'members') as { members: Member[] }).members.some((m) => m.name === 'Kim'))
    const storm = Array.from({ length: 16 }, async (_, i) => { await sleep(i * 2); return socket(thief) })
    const done = out === 'all' ? sleep(12).then(() => c.call('POST', '/api/abmelden', { all: true })) : sleep(12).then(() => a.call('POST', '/api/mitglied/entfernen', { id: kimId() }))
    const open = await Promise.all(storm); assert.equal((await done).status, 200); await sleep(150)
    assert.equal(open.filter((s) => s.alive()).length, 0, out)
  }
})
await step('Eine Person belegt nicht alle Plätze: die älteste Verbindung macht Platz', async () => {
  const c = await again(), open = []
  for (let i = 0; i < 11; i++) open.push(await socket(c))
  await sleep(100)
  assert.deepEqual(open.map((s) => s.alive()), [false, false, false, ...Array.from({ length: 8 }, () => true)])
  assert.deepEqual(open[0]!.last(), { t: 'elsewhere' })
  assert.ok((await socket(a)).alive())
})
await step('Zu viel an einem Tag wird abgelehnt und gesagt, andere arbeiten weiter', async () => {
  const c = await again(); await c.connect()
  for (let i = 0; i < 9; i++) c.ws!.send(JSON.stringify({ t: 'do', change: { opId: `flut-${i}`, label: 'Flut', records: Array.from({ length: 499 }, (_, k) => ({ type: 'plan', id: `flut-${i}-${k}`, patch: { title: 'x' } })) } }))
  await c.until(() => c.inbox.some((m) => m.t === 'error' && m.message.includes('Morgen geht es weiter')))
  a.do('Geht noch', 'plan', 'nach-der-flut', { title: 'Suppe' }); await a.until(() => Boolean(a.at('plan/nach-der-flut')))
})
await step('fremde Webseite darf keine Live-Verbindung öffnen', async () => {
  await assert.rejects(new Promise((ok, bad) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/live?h=${encodeURIComponent(a.home)}`, { headers: { cookie: a.cookie, origin: 'https://boese.example' } } as never); ws.onopen = ok; ws.onerror = () => bad(new Error('abgelehnt')) }))
})

const median = (l: number[]) => l.sort((x, y) => x - y)[Math.floor(l.length / 2)]!
const speed: string[] = []
for (const [latency, n] of [[0, 20], [0, 100], [100, 20], [100, 100]] as const) {
  fake.latency = latency
  const runs: number[] = []
  for (let i = 0; i < 5; i++) {
    fake.lists.get('liste-1')!.purchase = []
    await a.until(() => true); await sleep(60)
    const text = Array.from({ length: n }, (_, k) => `${k + 1} g Ding ${String.fromCharCode(97 + (k % 26))}${String.fromCharCode(97 + Math.floor(k / 26))}${latency}${i}`.replace(/\d+$/, (d) => 'abcdefghij'[Number(d) % 10]!)).join('\n')
    const t = performance.now(), r = await send(a, needsFrom(text, `s${latency}-${n}-${i}`))
    assert.equal(r.status, 200); runs.push(performance.now() - t)
  }
  speed.push(`  ${String(n).padStart(3)} Artikel, Bring! antwortet in ${String(latency).padStart(3)} ms: ${median(runs).toFixed(0)} ms`)
}
console.log(`\nTempo (Median)\n  Änderung bis zum anderen Handy, lokal: ${median(live).toFixed(1)} ms\n  Tippen auf "An Bring!" bis erledigt:\n${speed.join('\n')}`)
await step('Haushalt löschen entfernt alles, danach geht es von vorn', async () => {
  assert.equal((await a.call('POST', '/api/konto/loeschen', {})).status, 409)
  assert.equal((await a.call('POST', '/api/haushalt/loeschen', {})).status, 200)
  await a.until(() => a.inbox.some((m) => m.t === 'gone'))
  assert.equal((await a.call('GET', '/api/sicherung')).status, 403)
  a.home = ''
  assert.equal((await a.call('POST', '/api/konto/loeschen', {})).status, 200)
  assert.equal((await a.call('GET', '/api/ich')).status, 401)
  assert.equal((await a.call('POST', '/api/anmelden', { email: 'test@example.org', password: 'geheim', code: CODE })).status, 200)
  assert.equal((await a.call('GET', '/api/ich')).status, 200)
  // Ein Cookie als Einladung ist keine
  assert.equal((await a.call('POST', '/api/einladung/ansehen', { invite: a.cookie.split('=')[1] })).status, 404)
})
await step('Wer als Letzter geht, nimmt die Daten mit: später findet sie niemand auf der Bring!-Liste', async () => {
  a.home = (await a.call<{ household: string }>('POST', '/api/haushalt', { name: 'Allein', listUuid: 'liste-1', code: CODE })).data.household
  const c = new Phone(), look = async () => (await c.call<{ found: unknown[] }>('POST', '/api/anmelden', { email: 'zwei@example.org', password: 'geheim', code: CODE })).data.found.length
  assert.equal(await look(), 1)
  assert.equal((await a.call('POST', '/api/konto/loeschen', {})).status, 200)
  assert.equal(await look(), 0)
})
console.log(`\n${passed} Prüfungen insgesamt.`)
a.ws?.close(); b.ws?.close()
await stop()
process.exit(0)
