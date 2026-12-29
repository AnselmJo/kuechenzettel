// Der Untertitel in Bring!: Menge · Zusatz · Gericht
import type { Amount } from './types.ts'
import { formatAmount } from './units.ts'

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

// Für die Kachel in der App: Menge und Zusatz ohne die Gerichte dahinter
export function shortSpec(spec: string, dishes: string[] = []): string {
  const tail = [...new Set(dishes)].join(', ')
  return tail && spec === tail ? '' : tail && spec.endsWith(` · ${tail}`) ? spec.slice(0, -tail.length - 3) : spec
}
