// Nachgebauter Bring!-Server für Tests und Entwicklung ohne echtes Konto.
//   npm run bring-attrappe   ->  http://127.0.0.1:8790
// Anmelden mit test@example.org / geheim (zweite Person: zwei@example.org / geheim)
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

export interface FakeItem { uuid: string; itemId: string; specification: string; attributes?: { type: string; content: Record<string, boolean> }[] }
export interface FakeBring {
  url: string
  lists: Map<string, { name: string; purchase: FakeItem[]; recently: FakeItem[]; activity?: unknown[] }>
  log: { method: string; path: string; changes: number }[]
  latency: number
  fail: { status: number; times: number; afterApply?: boolean } | undefined
  noMarks: boolean // Bring! lehnt Markierungen ab
  expireTokens(): void
  killRefresh(): void
  close(): Promise<void>
}

const USERS: Record<string, { uuid: string; publicUuid: string; name: string }> = {
  'test@example.org': { uuid: 'user-1', publicUuid: 'pub-1', name: 'Alex' },
  'zwei@example.org': { uuid: 'user-2', publicUuid: 'pub-2', name: 'Kim' },
  'drei@example.org': { uuid: 'user-3', publicUuid: 'pub-3', name: 'Zweitkonto' }, // steht heimlich mit auf der Liste
}

const STORED = 191 // so viele Zeichen eines Untertitels behält Bring!, der Rest fällt still weg (Vorabtest 29.12.2026)

export async function startFakeBring(port = 0): Promise<FakeBring> {
  const tokens = new Map<string, string>() // Zugangstoken -> Nutzer
  const refresh = new Map<string, string>()
  let epoch = 0 // steigt, wenn ein Test alle Zugänge ungültig macht
  const issue = (user: string) => {
    // Wie echte JWT: in derselben Sekunde ausgestellt sind zwei Zugänge identisch
    const access_token = `a-${user}-${epoch}-${Math.floor(Date.now() / 1000)}`, refresh_token = `r-${randomUUID()}`
    tokens.set(access_token, user); refresh.set(refresh_token, user)
    return { access_token, refresh_token, token_type: 'Bearer', expires_in: 604799 }
  }
  const fake: FakeBring = {
    url: '', log: [], latency: 0, fail: undefined, noMarks: false,
    lists: new Map([
      ['liste-1', { name: 'Zuhause', purchase: [], recently: [] }],
      ['liste-2', { name: 'Drogerie', purchase: [], recently: [] }],
      ['liste-test', { name: 'Küchenzettel-Test', purchase: [], recently: [] }],
    ]),
    expireTokens: () => { epoch++; tokens.clear() },
    killRefresh: () => { epoch++; tokens.clear(); refresh.clear() },
    close: () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()) }),
  }
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(c as Buffer)
    const body = Buffer.concat(chunks).toString('utf8')
    const path = new URL(req.url!, 'http://x').pathname.replace(/^\/rest/, '')
    const json = (status: number, data?: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)) }
    if (fake.latency) await new Promise((r) => setTimeout(r, fake.latency))
    const entry = { method: req.method!, path, changes: 0 }
    fake.log.push(entry)
    if (fake.fail && !fake.fail.afterApply && fake.fail.times-- > 0) return json(fake.fail.status, { message: 'Störung', error: 'x', errorcode: 0 })

    if (path === '/v2/bringauth') {
      const f = new URLSearchParams(body), user = USERS[f.get('email') ?? '']
      if (!user || f.get('password') !== 'geheim') return json(401, { message: 'email password combination not existing', error: 'x', error_description: '', errorcode: 0 })
      return json(200, { ...user, bringListUUID: 'liste-1', email: f.get('email'), ...issue(user.uuid) })
    }
    if (path === '/v2/bringauth/token') {
      const old = new URLSearchParams(body).get('refresh_token') ?? '', user = refresh.get(old)
      if (!user) return json(401, { message: 'refresh token invalid', error: 'x', error_description: '', errorcode: 0 })
      refresh.delete(old) // jeder Erneuerungs-Token gilt nur einmal
      return json(200, issue(user))
    }
    const user = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''))
    if (!user) return json(401, { message: 'JWT access token is not valid', error: 'x', error_description: '', errorcode: 0 })
    if (!req.headers['x-bring-api-key']) return json(403, { message: 'api key', error: 'x' })

    if (/^\/bringusers\/[^/]+\/lists$/.test(path)) return json(200, { lists: [...fake.lists].map(([listUuid, l]) => ({ listUuid, name: l.name, theme: 'home' })) })
    const hit = /^\/v2\/bringlists\/([^/]+)(\/items|\/users|\/activity)?$/.exec(path)
    const list = hit && fake.lists.get(hit[1]!)
    if (!hit || !list) return json(404, { message: 'not found', error: 'x' })
    if (hit[2] === '/users') return json(200, { users: Object.values(USERS).slice(0, 2).map((u) => ({ publicUuid: u.publicUuid, name: u.name, pushEnabled: true, plusTryOut: false })) })
    if (hit[2] === '/activity') return json(200, { timeline: list.activity ?? [], timestamp: new Date().toISOString(), totalEvents: list.activity?.length ?? 0 })
    if (req.method === 'GET') {
      // Echtes Verhalten (Vorabtest 29.12.2026, node-bring-api und bring-api): Das Format hängt von der gemeldeten App ab.
      // webApp: flach, "name" statt "itemId", keine Kennung. android: unter "items", mit itemId und uuid.
      if (req.headers['x-bring-client'] === 'android') return json(200, { uuid: hit[1], status: 'SHARED', items: { purchase: list.purchase, recently: list.recently } })
      const old = (l: FakeItem[]) => l.map((i) => ({ specification: i.specification, name: i.itemId }))
      return json(200, { uuid: hit[1], status: 'SHARED', purchase: old(list.purchase), recently: old(list.recently) })
    }
    if (req.method === 'PUT' && hit[2] === '/items') {
      const { changes } = JSON.parse(body) as { changes: { itemId: string; spec: string; uuid?: string; operation: string; attribute?: { type: string; content: Record<string, boolean> } }[] }
      if (changes.some((c) => !c.itemId)) return json(400, { message: 'itemId missing', error: 'x', errorcode: 0 })
      // Aufbau nach bring-api (Vorschlag 318): eigene Änderung, nur für Artikel, die schon dastehen
      if (fake.noMarks && changes.some((c) => c.operation === 'ATTRIBUTE_UPDATE')) return json(400, { message: 'operation', error: 'x', errorcode: 0 })
      entry.changes = changes.length
      for (const c of changes) {
        const same = (i: FakeItem) => (c.uuid ? i.uuid === c.uuid : i.itemId === c.itemId)
        const old = list.purchase.find(same)
        if (c.operation === 'ATTRIBUTE_UPDATE') { if (old) old.attributes = [c.attribute!]; continue }
        list.recently = list.recently.filter((i) => !same(i) && !(c.operation === 'TO_PURCHASE' && i.itemId === c.itemId))
        if (c.operation === 'TO_PURCHASE') {
          // Neue Kennung heißt neue Kachel, auch wenn der Artikel schon dasteht
          const specification = c.spec.slice(0, STORED)
          if (old) old.specification = specification
          else list.purchase.push({ uuid: c.uuid ?? randomUUID(), itemId: c.itemId, specification })
        } else {
          list.purchase = list.purchase.filter((i) => !same(i))
          if (c.operation === 'TO_RECENTLY' && old) list.recently.unshift(old)
        }
      }
      // Störung, nachdem Bring! schon gespeichert hat (Antwort geht verloren)
      if (fake.fail?.afterApply && fake.fail.times-- > 0) return json(fake.fail.status, { message: 'Störung', error: 'x' })
      return json(204)
    }
    json(405)
  })
  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready))
  fake.url = `http://127.0.0.1:${(server.address() as { port: number }).port}/rest`
  return fake
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fake = await startFakeBring(8790)
  fake.latency = 120
  console.log(`Bring!-Attrappe läuft: ${fake.url}\nAnmelden: test@example.org / geheim`)
}
