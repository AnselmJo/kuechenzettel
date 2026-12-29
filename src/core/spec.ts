// Der Untertitel in Bring!: Menge · Zusatz · Gericht
import type { Amount } from './types.ts'
import { formatAmount, formatNumber, readAmount, sameKind } from './units.ts'

export const SPEC_LIMIT = 60 // darüber wird es auf der Kachel unlesbar
export const SPEC_MAX = 191 // mehr Zeichen speichert Bring! nicht, der Rest fiele still weg

export interface SpecPart { amount?: Amount; variant?: string }

export function buildSpec(parts: SpecPart[], notes: string[], dishes: string[], limit = SPEC_LIMIT): string {
  const amounts = parts
    .map((p) => [p.amount && formatAmount(p.amount), p.variant].filter(Boolean).join(' '))
    .filter(Boolean)
  const head = [[...new Set(amounts)].join(' + '), [...new Set(notes)].join(', ')].filter(Boolean).join(' · ')
  // Gerichte stehen ganz hinten. Passen nicht alle hinein, bleiben sie weg.
  const tail = [...new Set(dishes)].join(', ')
  const full = [head, tail].filter(Boolean).join(' · ')
  const fit = full.length <= limit ? full : head
  // Selbst kürzen: Sonst sähe die Kachel anders aus als vermerkt und gälte beim nächsten Mal als fremd
  return fit.length <= SPEC_MAX ? fit : `${fit.slice(0, SPEC_MAX - 1).trimEnd()}…`
}

// Zu einem fremden Untertitel dazuzählen: „1“ und 1 ergibt „2“. Nur reine Mengen derselben Art, jedes andere Wort bleibt stehen.
// rest: was sich nicht zusammenzählen lässt und dahinter muss
export function addTo(theirs: string, add: Amount[]): { spec: string; rest: Amount[] } {
  const pieces = theirs.split(' + '), rest: Amount[] = []
  for (const a of add) {
    const at = pieces.findIndex((p) => { const hit = PLAIN.test(p.trim()) ? readAmount(p) : undefined; return hit && !hit.rest.trim() && !hit.pack && sameKind(hit.amount, a) })
    if (at < 0) { rest.push(a); continue }
    const old = readAmount(pieces[at]!)!.amount, value = old.value + a.value, word = /\p{L}.*$/u.exec(pieces[at]!)?.[0]
    pieces[at] = !old.unit && word ? `${formatNumber(value)} ${word}` : formatAmount({ ...old, value }) // „1 Stück“ behält sein Wort
  }
  return { spec: pieces.join(' + '), rest }
}
const PLAIN = /^[\d.,½¼¾⅓⅔ ]+\s*[\p{L}]*\.?$/u // Zahl und höchstens eine Einheit, also nicht „ca. 200 g“ oder „2, bio“

// Für die Kachel in der App: Menge und Zusatz ohne die Gerichte dahinter
export function shortSpec(spec: string, dishes: string[] = []): string {
  const tail = [...new Set(dishes)].join(', ')
  return tail && spec === tail ? '' : tail && spec.endsWith(` · ${tail}`) ? spec.slice(0, -tail.length - 3) : spec
}
