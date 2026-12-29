// Mengen lesen, umrechnen, addieren und wieder schön ausgeben.
import type { Amount, Dimension } from './types.ts'

interface Unit { unit: string; factor: number; dimension: Dimension; spoon?: boolean }

const m = (factor: number): Unit => ({ unit: 'g', factor, dimension: 'mass' })
const v = (factor: number, spoon = false): Unit => ({ unit: 'ml', factor, dimension: 'volume', ...(spoon && { spoon }) })
const o = (unit: string): Unit => ({ unit, factor: 1, dimension: 'other' })
const piece: Unit = { unit: '', factor: 1, dimension: 'count' }

// Schlüssel immer klein und ohne Punkt
const UNITS: Record<string, Unit> = {
  mg: m(0.001), g: m(1), gr: m(1), gramm: m(1), kg: m(1000), kilo: m(1000), kilogramm: m(1000), pfund: m(500), pfd: m(500),
  ml: v(1), milliliter: v(1), cl: v(10), dl: v(100), deziliter: v(100), l: v(1000), lt: v(1000), ltr: v(1000), liter: v(1000),
  tl: v(5, true), teelöffel: v(5, true), teel: v(5, true), tsp: v(5, true),
  el: v(15, true), esslöffel: v(15, true), eßlöffel: v(15, true), essl: v(15, true), tbsp: v(15, true),
  stück: piece, stücke: piece, stk: piece, st: piece, mal: piece, x: piece,
  bund: o('Bund'), bd: o('Bund'), bünde: o('Bund'),
  dose: o('Dose'), dosen: o('Dose'), do: o('Dose'), konserve: o('Dose'),
  packung: o('Pck.'), packungen: o('Pck.'), pck: o('Pck.'), pkg: o('Pck.'), pack: o('Pck.'), päckchen: o('Pck.'), pckg: o('Pck.'), pk: o('Pck.'), paket: o('Pck.'), pakete: o('Pck.'), pckchn: o('Pck.'),
  becher: o('Becher'), bch: o('Becher'), glas: o('Glas'), gläser: o('Glas'), gl: o('Glas'),
  flasche: o('Flasche'), flaschen: o('Flasche'), fl: o('Flasche'),
  zehe: o('Zehe'), zehen: o('Zehe'), knoblauchzehe: o('Zehe'),
  prise: o('Prise'), prisen: o('Prise'), msp: o('Msp.'), messerspitze: o('Msp.'), messerspitzen: o('Msp.'),
  scheibe: o('Scheibe'), scheiben: o('Scheibe'), schb: o('Scheibe'),
  zweig: o('Zweig'), zweige: o('Zweig'), stiel: o('Stiel'), stiele: o('Stiel'), stängel: o('Stängel'), stange: o('Stange'), stangen: o('Stange'),
  blatt: o('Blatt'), blätter: o('Blatt'), würfel: o('Würfel'), wfl: o('Würfel'),
  beutel: o('Beutel'), btl: o('Beutel'), tüte: o('Tüte'), tüten: o('Tüte'), sack: o('Sack'),
  kopf: o('Kopf'), köpfe: o('Kopf'), knolle: o('Knolle'), knollen: o('Knolle'), rolle: o('Rolle'), rollen: o('Rolle'),
  kasten: o('Kasten'), kästen: o('Kasten'), kiste: o('Kiste'), kisten: o('Kiste'), netz: o('Netz'), netze: o('Netz'), schale: o('Schale'), schalen: o('Schale'),
  tafel: o('Tafel'), tafeln: o('Tafel'), tube: o('Tube'), tuben: o('Tube'), riegel: o('Riegel'), tasse: o('Tasse'), tassen: o('Tasse'),
  schuss: o('Schuss'), spritzer: o('Spritzer'), handvoll: o('Handvoll'), kugel: o('Kugel'), kugeln: o('Kugel'), portion: o('Portion'), portionen: o('Portion'),
}

const FRACTIONS: Record<string, number> = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅕': 1 / 5 }
const WORDS: Record<string, number> = { ein: 1, eine: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, halbe: 0.5, halber: 0.5, halbes: 0.5, anderthalb: 1.5 }

const FR = Object.keys(FRACTIONS).join('')
// eine einzelne Zahl: 1 ½ | 1 1/2 | 1/2 | ½ | 1.000 | 1,5 | 2
const NUM = `(?:\\d+\\s*[${FR}]|\\d+\\s+\\d+\\s*[\\/⁄]\\s*\\d+|\\d+\\s*[\\/⁄]\\s*\\d+|[${FR}]|\\d{1,3}(?:\\.\\d{3})+(?![\\d,])|\\d+(?:[.,]\\d+)?)`
const NUMBER = new RegExp(`^${NUM}`)

export function parseNumber(text: string): number | undefined {
  const s = text.trim()
  let hit = new RegExp(`^(\\d+)\\s*([${FR}])$`).exec(s)
  if (hit) return Number(hit[1]) + FRACTIONS[hit[2]!]!
  hit = /^(?:(\d+)\s+)?(\d+)\s*[\/⁄]\s*(\d+)$/.exec(s)
  if (hit) return Number(hit[3]) === 0 ? undefined : Number(hit[1] ?? 0) + Number(hit[2]) / Number(hit[3])
  if (FRACTIONS[s] !== undefined) return FRACTIONS[s]
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replaceAll('.', ''))
  const n = Number(s.replace(',', '.'))
  return s !== '' && Number.isFinite(n) ? n : undefined
}

export function findUnit(word: string): Unit | undefined {
  return UNITS[word.toLowerCase().replace(/\.$/, '')]
}

export function makeAmount(value: number, unit = ''): Amount | undefined {
  if (!Number.isFinite(value) || value <= 0) return undefined
  const u = unit === '' ? piece : findUnit(unit)
  if (!u) return undefined
  return { value: value * u.factor, unit: u.unit, dimension: u.dimension, ...(u.spoon && { spoon: true }) }
}

export interface AmountHit { amount: Amount; rest: string; pack?: string }

// Liest eine Menge am Anfang: "ca. 2 x 400 g Tomaten" -> 2 × 400 g
export function readAmount(input: string): AmountHit | undefined {
  let s = input.trim().replace(/^(ca\.?|circa|etwa|ungefähr|mind\.?|mindestens)\s+/i, '')
  s = s.replace(/^eine?[nrs]?\s+(?=halbe|viertel)/i, '')
  const word = /^([a-zäöü]+)\s+/i.exec(s)
  let value: number | undefined
  const wordValue = word ? WORDS[word[1]!.toLowerCase()] : undefined
  if (word && wordValue !== undefined) {
    // "eine Prise Salz", aber nicht "Ein Topf ..." ohne Einheit
    const after = s.slice(word[0].length)
    const next = /^([a-zäöü]+)/i.exec(after)
    if (!next || !findUnit(next[1]!)) {
      if (wordValue < 2 && wordValue !== 0.5) return undefined
    }
    value = wordValue
    s = after
  } else {
    const first = NUMBER.exec(s)
    if (!first) return undefined
    value = parseNumber(first[0])
    if (value === undefined) return undefined
    s = s.slice(first[0].length)
    // Bereich: beim Einkaufen zählt die größere Zahl
    const range = new RegExp(`^\\s*(?:-|–|—|bis)\\s*(${NUM})`).exec(s)
    if (range) {
      const upper = parseNumber(range[1]!)
      if (upper !== undefined) value = Math.max(value, upper)
      s = s.slice(range[0].length)
    }
    // "10er Pack", "3,5 %", "2. Wahl", "20cm" sind keine Mengen
    if (/^\s*(%|er\b|°|cm\b|mm\b|\.\s|\/)/i.test(s)) return undefined
    // "2 x 400 g"
    const times = new RegExp(`^\\s*[x×*]\\s*(${NUM})\\s*([a-zäöü]+)\\b`, 'i').exec(s)
    if (times) {
      const each = parseNumber(times[1]!)
      const unit = findUnit(times[2]!)
      if (each !== undefined && unit && unit.dimension !== 'count') {
        const amount = makeAmount(value * each, times[2]!)
        if (amount) return { amount, rest: s.slice(times[0].length).trim() }
      }
    }
  }
  // Einheit direkt dahinter, auch mit "gehäufter TL" oder "kl. Dose"
  const unitHit = /^\s*(?:(?:gehäufte[rn]?|gestrichene[rn]?|geh\.|gestr\.|kleine[rsn]?|kl\.|große[rsn]?|gr\.)\s+)?([a-zäöüß]+)\.?(?=$|[\s,;:(\/|-])/i.exec(s)
  const unit = unitHit ? findUnit(unitHit[1]!) : undefined
  if (unitHit && unit && !(unitHit[1]!.length <= 2 && unitHit[1]! !== unitHit[1]!.toLowerCase() && !/^(EL|TL|ML|KG|Bd|Do|Gl|Fl|Pk|St|L|G)$/i.test(unitHit[1]!))) {
    const amount = makeAmount(value, unitHit[1]!)
    if (amount) return { amount, rest: s.slice(unitHit[0].length).trim() }
  }
  if (/^[a-zäöü]/i.test(s) && !/^x\b/i.test(s)) return undefined // "7up"
  const amount = makeAmount(value)
  return amount ? { amount, rest: s.replace(/^\s*x\b/i, '').trim() } : undefined
}

// Menge am Ende: "Mehl 500 g", "Eier 6", "Milch x2"
export function readTrailingAmount(input: string): { amount: Amount; rest: string } | undefined {
  const s = input.trim()
  const hit = new RegExp(`^(.*?[a-zäöüß.)%\\d])[\\s,:]+(?:ca\\.?\\s*)?((?:x\\s*)?${NUM}(?:\\s*(?:-|–|bis)\\s*${NUM})?(?:\\s*[x×*]\\s*${NUM})?\\s*[a-zäöü]*\\.?)$`, 'i').exec(s)
  if (!hit) return undefined
  if (/\b(type|typ|größe|gr|nr|nummer|stufe|\d+er)$/i.test(hit[1]!)) return undefined
  if (/\d$/.test(hit[1]!) && !/(type|typ)\.?\s?\d+$/i.test(hit[1]!)) return undefined
  const read = readAmount(hit[2]!.replace(/^x\s*/i, ''))
  if (!read || read.rest !== '') return undefined
  return { amount: read.amount, rest: hit[1]!.trim() }
}

export const sameKind = (a: Amount, b: Amount) => a.dimension === b.dimension && a.unit === b.unit

// Addiert, was sich addieren lässt. Reihenfolge: Gewicht, Volumen, Stück, Rest.
const ORDER: Dimension[] = ['mass', 'volume', 'count', 'other']
export function sumAmounts(list: Amount[]): Amount[] {
  const out: Amount[] = []
  for (const a of list) {
    const hit = out.find((b) => sameKind(a, b))
    if (!hit) out.push({ ...a })
    else {
      hit.value += a.value
      if (!a.spoon) delete hit.spoon
    }
  }
  return out.sort((a, b) => ORDER.indexOf(a.dimension) - ORDER.indexOf(b.dimension) || a.unit.localeCompare(b.unit))
}

// a minus b, je Einheit. Negative Werte bleiben erhalten (= weniger gebraucht).
export function subtractAmounts(a: Amount[], b: Amount[]): Amount[] {
  const out = sumAmounts(a)
  for (const x of b) {
    const hit = out.find((y) => sameKind(x, y))
    if (hit) hit.value -= x.value
    else out.push({ ...x, value: -x.value })
  }
  return out.filter((x) => Math.abs(x.value) > 1e-6)
}

export const scaleAmount = (a: Amount, factor: number): Amount => ({ ...a, value: a.value * factor })

const NICE: [number, string][] = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]
export function formatNumber(n: number): string {
  const whole = Math.floor(n + 1e-9)
  const part = n - whole
  if (n < 20) for (const [value, sign] of NICE) if (Math.abs(part - value) < 0.02) return whole ? `${whole}${sign}` : sign
  const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2
  return String(Number(n.toFixed(digits))).replace('.', ',')
}

export function formatAmount(a: Amount): string {
  const { value, unit, dimension, spoon } = a
  if (dimension === 'mass') return value >= 1000 ? `${formatNumber(round(value / 1000, 0.05))} kg` : value < 1 ? `${formatNumber(value * 1000)} mg` : `${formatNumber(round(value, value < 20 ? 0.5 : value < 100 ? 1 : 5))} g`
  if (dimension === 'volume') {
    if (spoon && value < 150) return value >= 15 && value % 15 < 0.01 ? `${formatNumber(value / 15)} EL` : value > 30 ? `${formatNumber(round(value / 15, 0.5))} EL` : `${formatNumber(value / 5)} TL`
    return value >= 1000 ? `${formatNumber(round(value / 1000, 0.05))} l` : `${formatNumber(round(value, value < 100 ? 1 : 5))} ml`
  }
  return unit ? `${formatNumber(value)} ${plural(unit, value)}` : `${formatNumber(value)}`
}

// Beim Einkaufen lieber aufrunden als zu wenig
const round = (n: number, step: number) => Math.ceil(n / step - 0.02) * step

const PLURAL: Record<string, string> = { Dose: 'Dosen', Glas: 'Gläser', Flasche: 'Flaschen', Zehe: 'Zehen', Prise: 'Prisen', Scheibe: 'Scheiben', Zweig: 'Zweige', Stiel: 'Stiele', Stange: 'Stangen', Blatt: 'Blätter', Tüte: 'Tüten', Kopf: 'Köpfe', Knolle: 'Knollen', Rolle: 'Rollen', Kasten: 'Kästen', Kiste: 'Kisten', Netz: 'Netze', Schale: 'Schalen', Tafel: 'Tafeln', Tube: 'Tuben', Tasse: 'Tassen', Kugel: 'Kugeln', Portion: 'Portionen', Sack: 'Säcke' }
const plural = (unit: string, value: number) => (value > 1 || value === 0 ? PLURAL[unit] ?? unit : unit)
