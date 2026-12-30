// Nach dem Einkauf: was gekauft wurde, mit einem Tipp in den Vorrat. Angehakt ist, was ihr dort schon führt.
import { useState } from 'react'
import { answer, stockUp } from '../core/pantry.ts'
import { showStock } from '../core/stock.ts'
import { formatAmount } from '../core/units.ts'
import { Pic } from './food.tsx'
import { justBought, listBooks } from './shop.ts'
import { newId, useStore } from './store.ts'
import { Sheet, useToast } from './ui.tsx'

export function Bought({ onClose }: { onClose: () => void }) {
  const store = useStore(), toast = useToast(), [shown] = useState(justBought), [flips, setFlips] = useState<Record<string, boolean>>({}), { stored, symbols } = store.settings
  const on = (id: string, known: boolean) => flips[id] ?? known, chosen = shown.filter((b) => on(b.itemId, Boolean(b.item)))
  const save = () => {
    const records = chosen.map((b) => { const item = store.pantry.find((p) => p.id === b.item?.id); return { type: 'pantry', id: item?.id ?? newId(), patch: { ...stockUp(item, b.name, b.amount) } } })
    const label = chosen.length ? `${chosen.length} in den Vorrat` : 'Einkauf nicht in den Vorrat', seq = store.do(label, [...records, { type: 'setting', id: 'app', patch: { stored: answer(stored, shown, listBooks()) } }], { items: chosen.map((b) => b.name) })
    onClose(); if (chosen.length) toast({ text: label, undo: () => store.undo(seq) })
  }
  return (
    <Sheet label="In den Vorrat?" onClose={onClose} footer={<button className="btn btn-go w-full" onClick={save}>{chosen.length ? `${chosen.length} in den Vorrat` : 'Nichts davon'}</button>}>
      <p className="m-0 pb-2 text-mute">Angehakt ist, was ihr dort schon führt.</p>
      <div className="card px-4">{shown.map((b) => { const known = Boolean(b.item), yes = on(b.itemId, known); return (
        <label key={b.itemId} className="row cursor-pointer">
          <input type="checkbox" className="check" checked={yes} onChange={() => setFlips({ ...flips, [b.itemId]: !yes })} />
          {symbols && <Pic name={b.name} size={26} className={yes ? '' : 'opacity-50'} />}
          <span className={`min-w-0 flex-1 py-1.5 leading-tight ${yes ? '' : 'text-mute'}`}>{b.name}{b.item && <span className="block text-sm text-mute">bisher {showStock(b.item)}</span>}</span>
          <span className="text-sm text-mute">+ {formatAmount(b.amount)}</span>
        </label>) })}</div>
    </Sheet>
  )
}
