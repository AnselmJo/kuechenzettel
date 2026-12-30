// Verlauf: ein Rutsch, ein Eintrag. Wer, was, wann, und der Weg zurück.
import { useEffect } from 'react'
import type { Area } from '../core/bundles.ts'
import { ago } from './dates.ts'
import { store as shared, useStore } from './store.ts'
import { Avatar, Empty, reason, Sheet, useToast } from './ui.tsx'

const AREA: Record<Area, string> = { bring: 'Einkauf', list: 'Einkauf', direct: 'in Bring!', plan: 'Woche', recipe: 'Rezepte', pantry: 'Vorrat', other: 'Einstellungen' }

const few = (items: string[]) => (items.length > 6 ? `${items.slice(0, 5).join(', ')} und ${items.length - 5} weitere` : items.join(', '))

export function History({ onClose }: { onClose: () => void }) {
  const store = useStore(), toast = useToast()
  useEffect(() => { void shared.loadDirect() }, [])
  const back = async (seqs: number[]) => { try { await store.undo(...seqs) } catch (error) { toast({ text: reason(error), tone: 'bad' }) } }
  return (
    <Sheet tall label="Verlauf" onClose={onClose}>
      <ul className={`m-0 list-none px-4 py-0 ${store.bundles.length ? 'card' : ''}`}>{store.bundles.map((b) => {
        const who = store.member(b.by), one = b.rows.length === 1, { label } = b.rows[0]!, what = b.area === 'direct' ? few(b.items) : b.area === 'other' && !label.includes(':') && b.items.some((i) => !label.includes(i)) ? `${label}: ${few(b.items)}` : one || !b.items.length ? label : few(b.items)
        return (
          <li key={b.key} className="row !items-start py-3">
            <Avatar who={who} size={32} quiet />
            <div className="min-w-0 flex-1 leading-snug">
              <span className={`${b.undone ? 'text-mute line-through' : ''}`}>{what}</span>
              {one && b.area !== 'direct' && b.area !== 'other' && b.items.some((i) => !label.includes(i)) && <span className="block text-sm text-mute">{few(b.items)}</span>}
              <span className="block text-sm text-mute">{[who?.name ?? (b.area === 'direct' && 'Jemand'), b.area === 'direct' ? `in Bring! ${label}` : !one && b.area === 'bring' ? 'an Bring! gesendet' : !one && b.area === 'list' ? 'abgehakt oder geändert' : AREA[b.area], ago(b.at)].filter(Boolean).join(' · ')}</span>
            </div>
            {b.undone ? <span className="text-sm text-mute">zurückgenommen</span> : b.canUndo && <button className="link -my-2.5 shrink-0" onClick={() => void back(b.rows.filter((r) => r.canUndo).map((r) => r.seq))}>Zurück</button>}
          </li>
        )
      })}</ul>
      {!store.bundles.length && <Empty text="Noch nichts passiert" />}
    </Sheet>
  )
}
