// Listen verwalten: was in der App steht, in welcher Reihenfolge, und welcher Artikel wohin gehört.
import { useRef, useState } from 'react'
import { assignTo, visibleLists, type List } from '../core/lists.ts'
import { useStore } from './store.ts'
import { Heading, Icon, IconButton, Sheet, Switch, useToast } from './ui.tsx'

const PLAIN = 'min-h-11 max-w-44 border-0 bg-transparent text-right font-semibold text-blue'

export function Lists({ onClose }: { onClose: () => void }) {
  const store = useStore(), toast = useToast(), { lists: chosen, assign } = store.settings, { main } = store
  const shown = visibleLists(store.lists, chosen, main), hidden = store.lists.filter((l) => !shown.includes(l)), ids = shown.map((l) => l.listUuid)
  const save = (text: string, patch: Record<string, unknown>) => { const seq = store.do(text, [{ type: 'setting', id: 'app', patch }]); toast({ text, undo: () => store.undo(seq) }) }
  const name = (id: string) => store.lists.find((l) => l.listUuid === id)?.name
  const toggle = (l: List, on: boolean) => save(on ? `${l.name} wird gezeigt` : `${l.name} ausgeblendet`, { lists: on ? [...ids, l.listUuid] : ids.filter((id) => id !== l.listUuid) })
  const move = (from: number, to: number) => { if (from === to) return; const next = [...ids]; next.splice(to, 0, ...next.splice(from, 1)); save('Reihenfolge geändert', { lists: next }) }
  const right = (l: List) => (l.listUuid === main ? <span className="text-[15px] text-mute">Hauptliste</span> : <Switch label={`${l.name} in der App zeigen`} on={shown.includes(l)} onChange={(on) => toggle(l, on)} />)
  return (
    <Sheet tall label="Listen verwalten" onClose={onClose}>
      <Heading>In der App zeigen</Heading>
      <Sortable items={shown} onMove={move} right={right} />
      {hidden.map((l) => <div key={l.listUuid} className="row pl-[38px] text-mute"><span className="min-w-0 flex-1 truncate">{l.name}</span>{right(l)}</div>)}
      <p className="m-0 border-t border-line pt-3 text-[15px] text-mute">Neue Listen legst du in Bring! an. Sie erscheinen hier von selbst.</p>

      <Heading>Hauptliste</Heading>
      <label className="row">Zutaten der Woche<select className={`${PLAIN} ml-auto`} value={main} onChange={(e) => save(`Hauptliste ist ${name(e.target.value)}`, { main: e.target.value })}>{store.lists.map((l) => <option key={l.listUuid} value={l.listUuid}>{l.name}</option>)}</select></label>

      <Heading>Artikel mit fester Liste</Heading>
      {Object.entries(assign).sort(([a], [b]) => store.catalog.label(a).localeCompare(store.catalog.label(b), 'de')).map(([item, list]) => {
        const label = store.catalog.label(item)
        return (
          <div key={item} className="row !gap-1">
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <select className={PLAIN} aria-label={`Liste für ${label}`} value={name(list) ? list : ''} onChange={(e) => save(`${label} immer auf ${name(e.target.value)}`, { assign: assignTo(assign, item, e.target.value) })}>{!name(list) && <option value="">keine von deinen</option>}{store.lists.map((l) => <option key={l.listUuid} value={l.listUuid}>{l.name}</option>)}</select>
            <IconButton name="x" label={`${label} ohne feste Liste`} size={18} className="-mr-2.5 text-mute" onClick={() => save(`${label} ohne feste Liste`, { assign: assignTo(assign, item, undefined) })} />
          </div>
        )
      })}
      <p className="m-0 border-t border-line pt-3 text-[15px] text-mute">Dazu im Einkauf lange auf einen Artikel drücken.</p>
    </Sheet>
  )
}

// Am Griff ziehen. Mit der Tastatur: Pfeil hoch und runter
function Sortable({ items, onMove, right }: { items: List[]; onMove: (from: number, to: number) => void; right: (l: List) => React.ReactNode }) {
  const [drag, setDrag] = useState<{ at: number; y: number; to: number }>(), start = useRef(0), box = useRef<HTMLUListElement>(null)
  const height = () => (box.current?.firstElementChild as HTMLElement | undefined)?.offsetHeight ?? 52, clamp = (n: number) => Math.min(items.length - 1, Math.max(0, n))
  const shift = (i: number) => (!drag ? 0 : i === drag.at ? drag.y : i > drag.at && i <= drag.to ? -height() : i < drag.at && i >= drag.to ? height() : 0)
  return (
    <ul ref={box} className="m-0 list-none p-0">{items.map((l, i) => (
      <li key={l.listUuid} className={`row !gap-1 bg-bg ${drag?.at === i ? 'relative z-10 rounded-xl shadow-lg' : ''}`} style={{ translate: `0 ${shift(i)}px`, ...(drag && drag.at !== i && { transition: 'translate .15s' }) }}>
        <button data-drag className="-ml-2.5 grid size-11 shrink-0 cursor-grab touch-none place-items-center text-mute" aria-label={`${l.name} verschieben`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = e.clientY; setDrag({ at: i, y: 0, to: i }) }}
          onPointerMove={(e) => { if (drag) { const y = e.clientY - start.current; setDrag({ at: i, y, to: clamp(i + Math.round(y / height())) }) } }}
          onPointerUp={() => { if (drag) onMove(i, drag.to); setDrag(undefined) }} onPointerCancel={() => setDrag(undefined)}
          onKeyDown={(e) => { const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (step) { e.preventDefault(); onMove(i, clamp(i + step)) } }}><Icon name="grip" size={20} /></button>
        <span className="min-w-0 flex-1 truncate">{l.name}</span>{right(l)}
      </li>
    ))}</ul>
  )
}
