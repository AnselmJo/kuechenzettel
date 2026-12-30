// Listen verwalten: was in der App steht, in welcher Reihenfolge, und welcher Artikel wohin gehört.
import { useRef, useState } from 'react'
import { assignTo, visibleLists, type List } from '../core/lists.ts'
import { fixMarks, flipMark, readMarks } from '../core/marks.ts'
import { useStore } from './store.ts'
import { Heading, Icon, IconButton, MarkPicker, Sheet, Switch, useToast } from './ui.tsx'

const PLAIN = 'min-h-11 max-w-44 border-0 bg-transparent text-right font-semibold text-blue'

export function Lists({ onClose }: { onClose: () => void }) {
  const store = useStore(), toast = useToast(), { lists: order, hiddenLists, assign, marks } = store.settings, { main } = store
  const shown = visibleLists(store.lists, order, hiddenLists, main), hidden = store.lists.filter((l) => !shown.includes(l)), ids = shown.map((l) => l.listUuid)
  const save = (text: string, patch: Record<string, unknown>) => { const seq = store.do(text, [{ type: 'setting', id: 'app', patch }]); toast({ text, undo: () => store.undo(seq) }) }
  const name = (id: string) => store.lists.find((l) => l.listUuid === id)?.name
  const toggle = (l: List, on: boolean) => save(on ? `${l.name} wird gezeigt` : `${l.name} ausgeblendet`, { hiddenLists: on ? hiddenLists.filter((id) => id !== l.listUuid) : [...hiddenLists, l.listUuid] })
  const move = (from: number, to: number) => { if (from === to) return; const next = [...ids]; next.splice(to, 0, ...next.splice(from, 1)); save('Reihenfolge geändert', { lists: next }) }
  const right = (l: List) => (l.listUuid === main ? <span className="text-sm text-mute">Hauptliste</span> : <Switch label={`${l.name} in der App zeigen`} on={shown.includes(l)} onChange={(on) => toggle(l, on)} />)
  return (
    <Sheet tall label="Listen verwalten" onClose={onClose}>
      <Heading>In der App zeigen</Heading>
      <div className="card px-4"><Sortable items={shown} onMove={move} right={right} />
      {hidden.map((l) => <div key={l.listUuid} className="row pl-[38px] text-mute"><span className="min-w-0 flex-1 truncate">{l.name}</span>{right(l)}</div>)}</div>
      <p className="m-0 pt-3 text-sm text-mute">Neue Listen legst du in Bring! an. Sie erscheinen von selbst in der App.</p>

      <Heading>Hauptliste</Heading>
      <label className="card row !border-0 px-4">Zutaten der Woche<select className={`${PLAIN} ml-auto`} value={main} onChange={(e) => save(`Hauptliste ist ${name(e.target.value)}`, { main: e.target.value })}>{store.lists.map((l) => <option key={l.listUuid} value={l.listUuid}>{l.name}</option>)}</select></label>

      <Heading>Artikel mit fester Liste</Heading>
      {Object.keys(assign).length > 0 && <div className="card px-4">{Object.entries(assign).sort(([a], [b]) => store.catalog.label(a).localeCompare(store.catalog.label(b), 'de')).map(([item, list]) => {
        const label = store.catalog.label(item)
        return (
          <div key={item} className="row !gap-1">
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <select className={PLAIN} aria-label={`Liste für ${label}`} value={name(list) ? list : ''} onChange={(e) => save(`${label} immer auf ${name(e.target.value)}`, { assign: assignTo(assign, item, e.target.value) })}>{!name(list) && <option value="">keine von deinen</option>}{store.lists.map((l) => <option key={l.listUuid} value={l.listUuid}>{l.name}</option>)}</select>
            <IconButton name="x" label={`${label} ohne feste Liste`} size={18} className="-mr-2.5 text-mute" onClick={() => save(`${label} ohne feste Liste`, { assign: assignTo(assign, item, undefined) })} />
          </div>
        )
      })}</div>}
      <p className="m-0 pt-3 text-sm text-mute">Dazu im Einkauf lange auf einen Artikel drücken.</p>

      <Heading>Artikel mit fester Markierung</Heading>
      <form className="relative" onSubmit={(e) => { e.preventDefault(); const field = e.currentTarget.querySelector('input')!, item = field.value.trim().slice(0, 80); field.value = ''; if (item) save(`${item} immer Dringend`, { marks: fixMarks(marks, store.catalog.find(item).itemId, ['urgent']) }) }}><Icon name="plus" size={22} className="absolute inset-y-0 left-4 my-auto text-blue" /><input className="field !pl-11" aria-label="Artikel mit fester Markierung hinzufügen" placeholder="Artikel, zum Beispiel Milch" autoComplete="off" enterKeyHint="done" /></form>
      {Object.keys(marks).length > 0 && <div className="card mt-3 px-4">{Object.entries(marks).sort(([a], [b]) => store.catalog.label(a).localeCompare(store.catalog.label(b), 'de')).map(([item, text]) => {
        const label = store.catalog.label(item), own = readMarks(text)
        return (
          <div key={item} className="border-t border-line py-3 first:border-t-0">
            <div className="flex items-center"><span className="min-w-0 flex-1 truncate font-semibold">{label}</span><IconButton name="x" label={`${label} ohne feste Markierung`} size={18} className="-mr-2.5 text-mute" onClick={() => save(`${label} ohne feste Markierung`, { marks: fixMarks(marks, item, []) })} /></div>
            <MarkPicker label={`Markierung für ${label}`} marks={own} onFlip={(m) => save(`${label}: Markierung geändert`, { marks: fixMarks(marks, item, flipMark(own, m)) })} />
          </div>
        )
      })}</div>}
      <p className="m-0 pt-3 text-sm text-mute">Diese Artikel bekommen ihre Markierung jedes Mal von selbst, wenn du sie an Bring! schickst.</p>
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
      <li key={l.listUuid} className={`row !gap-1 bg-card ${drag?.at === i ? 'relative z-10 rounded-xl shadow-lg' : ''}`} style={{ translate: `0 ${shift(i)}px`, ...(drag && drag.at !== i && { transition: 'translate .15s' }) }}>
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
