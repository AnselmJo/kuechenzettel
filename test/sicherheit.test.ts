// Fremde Webseiten lesen und verschlüsseln, ohne echtes Netz
import { afterEach, describe, expect, it, vi } from 'vitest'
import { decrypt, encrypt, same, sign, unsign } from '../src/server/crypto.ts'
import { fetchPage, imageType, publicUrl, readLimited } from '../src/server/http.ts'

afterEach(() => vi.unstubAllGlobals())
const html = (body: string, headers = {}) => new Response(body, { headers: { 'content-type': 'text/html', ...headers } })

describe('fremde Webseiten', () => {
  it('nur öffentliche Adressen', () => {
    for (const ok of ['https://cookidoo.de/recipes/recipe/de-DE/r1', 'http://www.chefkoch.de/x', 'https://example.org:443/']) expect(publicUrl(ok)?.href, ok).toBeTruthy()
    for (const bad of ['http://127.0.0.1/', 'http://[::ffff:10.0.0.1]/', 'http://0x7f000001/', 'http://localhost/', 'http://fritz.box/', 'http://router.lan/', 'http://metadata.internal/', 'https://x.example.org:8443/', 'https://a:b@example.org/', 'ftp://example.org/', 'javascript:alert(1)', 'quatsch']) expect(publicUrl(bad), bad).toBeUndefined()
  })
  it('folgt Weiterleitungen nur zu öffentlichen Adressen', async () => {
    const seen: string[] = []
    vi.stubGlobal('fetch', async (u: URL) => { seen.push(u.href); return u.pathname === '/gut' ? new Response(null, { status: 302, headers: { location: '/ziel' } }) : u.pathname === '/boese' ? new Response(null, { status: 302, headers: { location: 'http://192.168.178.1/' } }) : u.pathname === '/kreis' ? new Response(null, { status: 302, headers: { location: '/kreis' } }) : html('da') })
    expect(await fetchPage(new URL('https://example.org/gut'))).toEqual({ url: 'https://example.org/ziel', html: 'da' })
    expect(await fetchPage(new URL('https://example.org/boese'))).toBeUndefined()
    expect(seen.some((u) => u.includes('192.168'))).toBe(false)
    expect(await fetchPage(new URL('https://example.org/kreis'))).toBeUndefined()
    expect(seen.length).toBeLessThan(10)
  })
  it('liest nie mehr als erlaubt, auch ohne Größenangabe', async () => {
    const endless = () => new Response(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(1000)) }))
    expect(await readLimited(endless(), 5000)).toBeUndefined()
    expect(await readLimited(new Response('hallo'), 5)).toHaveLength(5)
  })
})
describe('Verschlüsselung', () => {
  it('gehört zu einer Person und lässt sich nicht verändern', async () => {
    const box = await encrypt('geheim', { token: 'x' }, 'person-1')
    expect(box).not.toContain('token')
    expect(await decrypt('geheim', box, 'person-1')).toEqual({ token: 'x' })
    await expect(decrypt('geheim', box, 'person-2')).rejects.toThrow()
    await expect(decrypt('anders', box, 'person-1')).rejects.toThrow()
  })
  it('Unterschriften und Vergleiche', async () => {
    const s = await sign('geheim', 'wert')
    expect([await unsign('geheim', s), await unsign('geheim', `${s}x`), await unsign('anders', s), await unsign('geheim', 'wert')]).toEqual(['wert', undefined, undefined, undefined])
    expect([await same('a', 'a'), await same('a', 'b'), await same('', 'a')]).toEqual([true, false, false])
  })
  it('Bilder werden am Inhalt erkannt', () => expect([imageType(new Uint8Array([0xff, 0xd8, 0xff, 0])), imageType(new TextEncoder().encode('<svg>'))]).toEqual(['image/jpeg', undefined]))
})
