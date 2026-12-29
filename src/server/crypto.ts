// Verschlüsseln, Signieren, Fingerabdrücke. Nur eingebaute Web-Krypto.
const enc = new TextEncoder()
export const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
export const fromB64 = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
export const random = (bytes = 32) => toB64(crypto.getRandomValues(new Uint8Array(bytes)))
export const sha256 = async (s: string) => toB64(await crypto.subtle.digest('SHA-256', enc.encode(s)))

const aesKey = async (secret: string) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(`aes:${secret}`)), 'AES-GCM', false, ['encrypt', 'decrypt'])
// owner bindet den Schlüsseltext an eine Person: woanders eingesetzt, lässt er sich nicht öffnen
export async function encrypt(secret: string, value: unknown, owner: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(owner) }, await aesKey(secret), enc.encode(JSON.stringify(value)))
  return `${toB64(iv)}.${toB64(data)}`
}
export async function decrypt<T>(secret: string, value: string, owner: string): Promise<T> {
  const [iv = '', data = ''] = value.split('.')
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv), additionalData: enc.encode(owner) }, await aesKey(secret), fromB64(data)))) as T
}

// Vergleich über Fingerabdrücke: die Dauer verrät nichts über den richtigen Wert
export async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return diff === 0
}

const hmacKey = (secret: string) => crypto.subtle.importKey('raw', enc.encode(`hmac:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
export const sign = async (secret: string, value: string) => `${value}.${toB64(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(value)))}`
export async function unsign(secret: string, signed: string | undefined): Promise<string | undefined> {
  if (!signed) return undefined
  const at = signed.lastIndexOf('.')
  if (at < 1) return undefined
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromB64(signed.slice(at + 1)), enc.encode(signed.slice(0, at)))
    return ok ? signed.slice(0, at) : undefined
  } catch { return undefined }
}
