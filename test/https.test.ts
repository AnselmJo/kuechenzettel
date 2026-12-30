// Ohne https geht nichts durch: die Seite leitet um, die Wege dahinter lehnen ab.
// wrangler dev kennt nur localhost, deshalb hier direkt gegen den Einstieg.
import { describe, expect, it, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }))
const { default: worker } = await import('../src/server/worker.ts')
const refuse = () => { throw new Error('darf niemand fragen') }
const env = { SECRET: 'x'.repeat(40), HAUSCODE: 'haus-code-im-test', BRING_URL: 'https://bring.example', ASSETS: { fetch: async (r: Request | string) => { const { pathname } = new URL(typeof r === 'string' ? r : r.url); return pathname === '/' ? new Response('Seite') : new Response(null, { status: 404 }) } }, HOUSEHOLD: { get: refuse }, PERSON: { get: refuse }, GUARD: { get: refuse } }
const ask = async (url: string, init?: RequestInit) => { const r = await worker.fetch(new Request(url, init) as never, env as never); return [r.status, r.headers.get('location')] }

describe('Hauscode', () => {
  it('nach zehn falschen ist Pause, auch für den richtigen. Andere Anschlüsse merken davon nichts', async () => {
    const knock = async (code: string, ip: string) => (await ask('https://kz.example.org/api/anmelden', { method: 'POST', body: JSON.stringify({ email: 'a@example.org', password: 'x', code }), headers: { origin: 'https://kz.example.org', 'cf-connecting-ip': ip } }))[0]
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (let i = 0; i < 10; i++) expect(await knock(`geraten-${i}`, '2001:db8:1:2::' + i)).toBe(403)
    expect([await knock('geraten', '2001:db8:1:2::99'), await knock('haus-code-im-test', '2001:db8:1:2::99')]).toEqual([429, 429])
    expect([await knock('geraten', '2001:db8:9:9::1'), await knock('haus-code-im-test', '2001:db8:9:9::1')]).toEqual([403, 500]) // 500: erst hinter der Tür fragt er die Attrappe, die hier fehlt
    vi.restoreAllMocks()
  })
})

describe('nur https', () => {
  it('die Seite leitet um, auch mit Pfad und Anhang', async () => {
    expect(await ask('http://kz.example.org/einladung?x=1')).toEqual([301, 'https://kz.example.org/einladung?x=1'])
    expect(await ask('http://kz.example.org/assets/gibtsnicht.js')).toEqual([301, 'https://kz.example.org/assets/gibtsnicht.js'])
    expect([await ask('https://kz.example.org/'), await ask('https://kz.example.org/einladung'), await ask('https://kz.example.org/.env')]).toEqual([[200, null], [200, null], [404, null]])
  })
  it('Anmelden, Live und Rezepte werden abgelehnt, ohne jemanden zu fragen', async () => {
    const seen = vi.fn(); vi.stubGlobal('fetch', seen)
    for (const path of ['/api/anmelden', '/api/gast', '/api/ich', '/live', '/t/x/y']) expect((await ask(`http://kz.example.org${path}`, path.startsWith('/api/') ? { method: 'POST', body: '{}', headers: { origin: 'http://kz.example.org' } } : {}))[0], path).toBe(403)
    expect(seen).not.toHaveBeenCalled(); vi.unstubAllGlobals()
  })
  it('auf dem eigenen Rechner geht es zum Entwickeln ohne', async () => {
    for (const host of ['localhost:8787', '127.0.0.1:8787']) expect((await ask(`http://${host}/`))[0]).toBe(200)
    expect((await ask('http://localhost.boese.example/'))[0]).toBe(301)
  })
})
