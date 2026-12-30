// Der offizielle Weg: Bring! liest eine öffentliche Seite mit schema.org-Rezept
// und öffnet seine App mit einer Auswahl. Braucht kein Bring!-Passwort.
import type { BringChange } from '../core/types.ts'

export const deeplink = (pageUrl: string) =>
  `https://api.getbring.com/rest/bringrecipes/deeplink?${new URLSearchParams({ url: pageUrl, source: 'web', baseQuantity: '1', requestedQuantity: '1' })}`

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Brings Leser verschluckt sich an Brüchen ("1 ¼ TL Pfeffer" wird zum Artikel
// "¼ TL Pfeffer"), an "Prisen" und "Zehen" ("1 Zehe Knoblauch" wird zum Artikel "Zehe Knoblauch").
// Deshalb Dezimalzahlen, und solche Einheiten hinter dem Namen. "1,5 l" liest er richtig (geprüft am 30.12.2026).
export function officialLine(name: string, spec: string): string {
  const [amount = '', ...rest] = spec.split(' · ')
  const simple = amount
    .replace(/(\d+)?([½¼¾⅓⅔⅛])/g, (_all, whole: string | undefined, f: string) => String(Number(whole ?? 0) + { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 0.33, '⅔': 0.67, '⅛': 0.13 }[f]!).replace('.', ','))
  const usable = /^\d+(?:,\d+)?(?: (?:g|kg|ml|l|TL|EL|Bund|Dosen?|Pck\.|Becher|Gläs?e?r?|Flaschen?))?$/.test(simple)
  const notes = [usable ? '' : simple, ...rest].filter(Boolean).join(', ')
  return `${usable ? `${simple} ` : ''}${name}${notes ? `, ${notes}` : ''}`
}

export function importPage(title: string, items: { name: string; spec: string }[], pageUrl: string): string {
  const lines = items.map((i) => officialLine(i.name, i.spec))
  const data = { '@context': 'https://schema.org', '@type': 'Recipe', name: title, author: { '@type': 'Organization', name: 'Küchenzettel' }, recipeYield: '1', recipeIngredient: lines }
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script></head>
<body><h1>${esc(title)}</h1><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p><a href="${esc(deeplink(pageUrl))}">In Bring! öffnen</a></p></body></html>`
}

export const itemsForOfficial = (changes: BringChange[], label: (itemId: string) => string) =>
  changes.filter((c) => c.operation === 'TO_PURCHASE').map((c) => ({ name: label(c.itemId), spec: c.spec }))
