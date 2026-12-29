// Der Untertitel in Bring!: Menge · Zusatz · Gericht
import type { Amount } from './types.ts'
import { formatAmount } from './units.ts'

export const SPEC_LIMIT = 60 // darüber wird es auf der Kachel unlesbar

export interface SpecPart { amount?: Amount; variant?: string }

export function buildSpec(parts: SpecPart[], notes: string[], dishes: string[], limit = SPEC_LIMIT): string {
  const amounts = parts
    .map((p) => [p.amount && formatAmount(p.amount), p.variant].filter(Boolean).join(' '))
    .filter(Boolean)
  const head = [[...new Set(amounts)].join(' + '), [...new Set(notes)].join(', ')].filter(Boolean).join(' · ')
  // Gerichte stehen ganz hinten. Passen nicht alle hinein, bleiben sie weg.
  const tail = [...new Set(dishes)].join(', ')
  const full = [head, tail].filter(Boolean).join(' · ')
  return full.length <= limit ? full : head
}
