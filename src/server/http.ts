// Kleinkram rund um Anfragen: Fehler, Größenbegrenzung, Schutz-Kopfzeilen, fremde Webseiten lesen.
export class Problem extends Error { status: number; kind: string; constructor(status: number, message: string, kind = 'error') { super(message); this.status = status; this.kind = kind } }

export const SHIELD: Record<string, string> = {
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-resource-policy': 'same-origin', 'strict-transport-security': 'max-age=31536000',
}
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...SHIELD, ...headers } })

// Ohne https könnte jeder im selben Netz mitlesen, auch das Passwort. Ausnahme ist nur der eigene Rechner beim Entwickeln
export const unsafe = (url: URL) => url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

// Liest höchstens max Bytes, auch wenn die Gegenseite keine oder eine falsche Größe nennt
export async function readLimited(source: Request | Response, max: number): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (Number(source.headers.get('content-length') ?? 0) > max) return undefined
  if (!source.body) return new Uint8Array(0)
  const reader = (source.body as ReadableStream<Uint8Array>).getReader(), parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) { await reader.cancel().catch(() => undefined); return undefined }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.byteLength }
  return out
}

export async function body<T extends object>(request: Request, max = 5000): Promise<Partial<T>> {
  const bytes = await readLimited(request, max)
  if (!bytes) throw new Problem(413, 'Zu groß.')
  let data: unknown
  try { data = JSON.parse(new TextDecoder().decode(bytes)) } catch { throw new Problem(400, 'Anfrage nicht lesbar.') }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Problem(400, 'Anfrage nicht lesbar.')
  return data as Partial<T>
}

// Nur öffentliche Webseiten: keine IP-Adressen, keine Namen aus dem Heimnetz, keine ungewöhnlichen Ports
export function publicUrl(link: string, base?: string): URL | undefined {
  let url: URL
  try { url = new URL(link, base) } catch { return undefined }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || (url.port && url.port !== '80' && url.port !== '443')) return undefined
  if (!/\.[a-z][a-z0-9-]+\.?$/i.test(url.hostname) || /(^|\.)(local|localhost|internal|intranet|home|lan|box|arpa|test|corp|onion)\.?$/i.test(url.hostname)) return undefined
  return url
}

// Weiterleitungen werden einzeln geprüft, sonst käme man über einen Umweg doch ins Heimnetz
export async function fetchPage(start: URL, max = 3_000_000): Promise<{ url: string; html: string } | undefined> {
  let url: URL | undefined = start
  for (let hop = 0; hop < 5 && url; hop++) {
    const res: Response = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (compatible; Kuechenzettel; private Nutzung)', accept: 'text/html', 'accept-language': 'de' }, signal: AbortSignal.timeout(6000) })
    if (res.status >= 300 && res.status < 400) { url = publicUrl(res.headers.get('location') ?? '', url.href); continue }
    if (!res.ok || !/html/.test(res.headers.get('content-type') ?? '')) return undefined
    const bytes = await readLimited(res, max)
    return bytes && { url: url.href, html: new TextDecoder().decode(bytes) }
  }
  return undefined
}

const SIGNATURES: [string, (b: Uint8Array) => boolean][] = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ['image/webp', (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP'],
]
// Was es wirklich ist, nicht was behauptet wird
export const imageType = (b: Uint8Array) => SIGNATURES.find(([, is]) => is(b))?.[0]
