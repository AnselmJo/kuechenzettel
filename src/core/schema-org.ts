// Rezepte aus Webseiten lesen: schema.org-Daten, ersatzweise Brings Leser.
import type { Recipe } from './types.ts'
import { isCookidoo, parseLine, toIngredient } from './import.ts'

type Json = Record<string, unknown>
const text = (v: unknown): string => (Array.isArray(v) ? text(v[0]) : typeof v === 'string' ? v : typeof v === 'number' ? String(v) : v && typeof v === 'object' ? text((v as Json).name ?? (v as Json).url ?? (v as Json).text ?? '') : '')
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', shy: '', ndash: '–', eacute: 'é' }
export const cleanText = (s: string) =>
  s.slice(0, 20_000).replace(/<\/?(?:b|i|em|strong|a|span)\b[^<>]*>/gi, '').replace(/<[^<>]+>/g, ' ').replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex: string, dec: string, name: string) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITIES[name] ?? all)).replace(/\s+/g, ' ').trim()

const isoMinutes = (v: unknown) => {
  const hit = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/i.exec(text(v))
  return hit ? Number(hit[1] ?? 0) * 1440 + Number(hit[2] ?? 0) * 60 + Number(hit[3] ?? 0) || undefined : undefined
}

// Was zwischen Anfang und Ende steht, eins nach dem anderen. Jede Stelle wird nur einmal gelesen, auch wenn eine Seite es darauf anlegt
function* between(html: string, open: RegExp, close: RegExp): Generator<[tag: string, inside: string]> {
  const from = new RegExp(open, 'gi'), to = new RegExp(close, 'gi')
  for (let a; (a = from.exec(html)); ) { to.lastIndex = from.lastIndex; const z = to.exec(html); if (!z) return; yield [a[0], html.slice(from.lastIndex, z.index)]; from.lastIndex = to.lastIndex }
}

function findRecipe(node: unknown): Json | undefined {
  if (Array.isArray(node)) { for (const n of node) { const hit = findRecipe(n); if (hit) return hit } return undefined }
  if (!node || typeof node !== 'object') return undefined
  const n = node as Json
  const types = ([] as unknown[]).concat(n['@type'] ?? [])
  if (types.some((t) => /(^|\/)Recipe$/.test(String(t)))) return n
  return findRecipe(n['@graph']) ?? findRecipe(n.mainEntity) ?? findRecipe(n.mainEntityOfPage)
}

function steps(node: unknown): string[] {
  if (typeof node === 'string') return node.slice(0, 100_000).replace(/[ \t]+/g, ' ').replace(/<\/(p|li)>|<br\s*\/?>/gi, '\n').split(/\n|(?<=\.)\s+(?=\d+[.)]\s)/).map((s) => cleanText(s).replace(/^\d+[.)]\s*/, '').trim()).filter(Boolean)
  if (Array.isArray(node)) return node.flatMap(steps)
  if (node && typeof node === 'object') { const n = node as Json; return n.itemListElement ? steps(n.itemListElement) : steps(text(n.text ?? n.name)) }
  return []
}

// Wie die Seite heißt, ohne den angehängten Namen der Webseite. Dazu ihr Vorschaubild. „Cookidoo® – …“ ist nur die Begrüßung
export function pageFromHtml(html: string, url: string): Recipe | undefined {
  const tags = html.match(/<meta\b[^<>]*>/gi) ?? []
  const meta = (name: string) => { for (const tag of tags) if (new RegExp(`(?:property|name)\\s*=\\s*["']?${name}["'\\s>]`, 'i').test(tag)) return cleanText(/content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag)?.slice(1).find((x) => x !== undefined) ?? '') || undefined; return undefined }
  const full = meta('og:title') ?? cleanText(between(html, /<title\b[^<>]*>/, /<\/title>/).next().value?.[1] ?? ''), site = [meta('og:site_name'), new URL(url).hostname.replace(/^www\./, '').split('.')[0]].filter(Boolean).map((s) => s!.toLowerCase())
  const parts = full.split(/\s+[|–—·-]\s+|\s*\|\s*/), tail = parts.at(-1)?.toLowerCase() ?? ''
  const title = (parts.length > 1 && site.some((s) => tail.includes(s) || s.includes(tail)) ? full.slice(0, full.toLowerCase().lastIndexOf(tail)).replace(/[\s|–—·-]+$/, '') : full).slice(0, 120).trim(), imageUrl = meta('og:image') ?? ''
  return title && !(isCookidoo(url) && /^cookidoo\b/i.test(title)) ? { title, source: isCookidoo(url) ? 'cookidoo' : 'web', url, ingredients: [], ...(/^https:/.test(imageUrl) && { imageUrl }) } : undefined
}

export function recipeFromHtml(html: string, url: string): Recipe | undefined {
  for (const [tag, inside] of between(html, /<script\b[^<>]*>/, /<\/script>/)) {
    if (!/type\s*=\s*["']?application\/ld\+json/i.test(tag)) continue
    let data: unknown
    try { data = JSON.parse(inside.trim().replace(/[\u0000-\u001f]+/g, ' ')) } catch { continue }
    const r = findRecipe(data)
    if (!r) continue
    const lines = ([] as unknown[]).concat(r.recipeIngredient ?? r.ingredients ?? []).slice(0, 150).map((l) => cleanText(text(l)).slice(0, 400)).filter(Boolean)
    const servings = Number(/\d+/.exec(([] as unknown[]).concat(r.recipeYield ?? r.yield ?? '').map(text).find((v) => /\d/.test(v)) ?? '')?.[0])
    const image = ([] as unknown[]).concat(r.image ?? [])[0]
    const imageUrl = typeof image === 'string' ? image : text((image as Json | undefined)?.url)
    const minutes = isoMinutes(r.totalTime) ?? ((isoMinutes(r.prepTime) ?? 0) + (isoMinutes(r.cookTime) ?? 0) || undefined)
    const list = steps(r.recipeInstructions)
    return {
      title: cleanText(text(r.name)) || 'Rezept', source: isCookidoo(url) ? 'cookidoo' : 'web', url,
      ingredients: lines.map((l) => parseLine(l)).filter((i) => i !== undefined).map(toIngredient),
      ...(servings > 0 && { servings }), ...(minutes && { minutes }), ...(/^https:/.test(imageUrl) && { imageUrl }), ...(list.length && !isCookidoo(url) && { steps: list }), // Cookidoo wird in Cookidoo gekocht
    }
  }
  return undefined
}

// Brings Leser trennt "1 ¼ TL Pfeffer" falsch in Artikel "¼ TL Pfeffer" und
// Menge "1". Wieder zusammengesetzt liest unser Kern die Zeile richtig.
export interface BringParsed { name?: string; imageUrl?: string; baseQuantity?: number; time?: string; items?: { itemId: string; spec?: string | null }[] }
export function recipeFromBringParser(d: BringParsed, url: string): Recipe | undefined {
  if (!d.items?.length) return undefined
  const minutes = isoMinutes(d.time)
  return {
    title: d.name ?? 'Rezept', source: isCookidoo(url) ? 'cookidoo' : 'web', url,
    ...(d.baseQuantity && { servings: d.baseQuantity }), ...(minutes && { minutes }), ...(d.imageUrl?.startsWith('https:') && { imageUrl: d.imageUrl }),
    ingredients: d.items.map(({ itemId, spec }) => {
      const [first = '', ...rest] = (spec ?? '').split(/,(?!\d)/)
      const amountFirst = /^\s*(ca\.?\s*)?[\d½¼¾⅓⅔⅛]/.test(first)
      return parseLine(amountFirst ? [`${first.trim()} ${itemId}`, ...rest].join(',') : [itemId, first, ...rest].filter((p) => p.trim()).join(', '))
    }).filter((i) => i !== undefined).map(toIngredient),
  }
}
