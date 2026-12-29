// Vorräte: jede Kachel zeigt Bild, Füllstand und Menge. Plus und minus sofort, der Rest in den Details.
import { useState } from 'react'
import { parseLine } from '../core/import.ts'
import { expiring, missing, missingSource } from '../core/pantry.ts'
import { level, onePack, showStock, stateOf, step } from '../core/stock.ts'
import type { PantryItem } from '../core/types.ts'
import { sameKind } from '../core/units.ts'
import { Bar, type Go } from './alt.tsx'
import { Pic } from './food.tsx'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { Empty, Icon, IconButton, Ring, Sheet, useToast } from './alt.tsx'

const TONE = { have: 'var(--good)', low: 'var(--warn)', out: 'var(--bad)' }
const RANK = { out: 0, low: 1, have: 2 }
const daysLeft = (iso: string) => Math.round((Date.parse(iso) - Date.parse(today())) / 86_400_000)

export function Pantry({ go }: { go: Go }) {
  const store = useStore(), send = useSend(), [text, setText] = useState(''), [edit, setEdit] = useState<string>()
  const list = [...store.pantry].sort((a, b) => RANK[a.state] - RANK[b.state] || a.name.localeCompare(b.name, 'de'))
  const gone = missing(list), soon = new Set(expiring(list, today()).map((p) => p.id)), item = list.find((p) => p.id === edit)
  const change = (p: PantryItem, d: 1 | -1) => store.do(`${p.name} ${d > 0 ? 'mehr' : 'weniger'}`, [{ type: 'pantry', id: p.id, patch: { ...step(p, d) } }])
  const add = () => {
    const got = parseLine(text)
    if (!got) return
    const known = list.find((p) => store.catalog.find(p.name).itemId === store.catalog.find(got.name).itemId)
    // Ohne Angabe zählt eine übliche Packung, sonst wird addiert
    const more = got.amount ?? onePack(got.name), amount = known?.amount && sameKind(known.amount, more) ? { ...known.amount, value: known.amount.value + more.value } : more
    store.do(`${got.name} im Vorrat`, [{ type: 'pantry', id: known?.id ?? newId(), patch: { name: known?.name ?? got.name, amount, state: stateOf(amount, known?.minimum) } }])
    setText('')
  }
  return (
    <>
      <Bar go={go}><form className="relative w-full" onSubmit={(e) => { e.preventDefault(); add() }}><input id="vorrat" className="field !pr-12" placeholder="Reis 1 kg" aria-label="Vorrat hinzufügen" autoComplete="off" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} /><button className="icon absolute top-0 right-0 text-blue" aria-label="Hinzufügen"><Icon name="plus" size={22} /></button></form></Bar>
      <main className="px-4 pb-44">
        <div className="grid grid-cols-2 gap-2.5 pt-1">{list.map((p) => (
          <div key={p.id} className="rounded-[22px] bg-soft">
            <button className="relative flex w-full flex-col items-center gap-1 px-2 pt-3" aria-label={`${p.name}, ${showStock(p)}, Details`} onClick={() => setEdit(p.id)}>
              <Ring value={p.always ? 1 : level(p)} tone={p.always ? 'var(--blue)' : TONE[p.state]} size={76}><Pic name={p.name} size={44} className={p.state === 'out' ? 'off' : ''} /></Ring>
              <span className="name mt-0.5 truncate">{p.name}</span>
              {soon.has(p.id) && <span className="absolute top-2.5 right-2.5 flex items-center gap-0.5 text-sm font-bold text-warn" aria-label={`noch ${daysLeft(p.expires!)} Tage haltbar`}><Icon name="hourglass-medium" size={18} fill />{daysLeft(p.expires!)}</span>}
              {p.always && <Icon name="infinity" size={20} className="absolute top-2.5 right-3 text-blue" />}
            </button>
            <div className="flex items-center justify-between px-0.5 pb-0.5"><IconButton name="minus" label={`${p.name} weniger`} size={18} onClick={() => change(p, -1)} /><b className={`text-[15px] tabular-nums ${p.state === 'out' ? 'text-bad' : p.state === 'low' ? 'text-warn' : ''}`}>{showStock(p)}</b><IconButton name="plus" label={`${p.name} mehr`} size={18} onClick={() => change(p, 1)} /></div>
          </div>))}</div>
        {!list.length && <Empty icon="package" text="Trage oben ein, was ihr zu Hause habt." />}
      </main>
      {gone.length > 0 && <div className="fix pointer-events-none bottom-[84px] z-10 flex justify-center"><button className="btn btn-go pointer-events-auto !min-h-14 !px-6 text-lg shadow-lg" aria-label={`${gone.length} Fehlende an Bring! senden`} onClick={() => void send(needsForItems(missingSource(list).ingredients, 'vorrat'))}><Icon name="basket" size={26} fill />{gone.length}<Icon name="caret-right" size={16} />Bring!</button></div>}
      {item && <Details key={item.id} item={item} onClose={() => setEdit(undefined)} onStep={(d) => change(item, d)} />}
    </>
  )
}

function Details({ item: p, onClose, onStep }: { item: PantryItem; onClose: () => void; onStep: (d: 1 | -1) => void }) {
  const store = useStore(), toast = useToast()
  const set = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'pantry', id: p.id, patch }])
  const least = (d: 1 | -1) => { const { amount } = step({ name: p.name, ...(p.minimum && { amount: p.minimum }) }, d); set('Mindestens geändert', { minimum: amount, state: stateOf(p.amount, amount ?? undefined) }) }
  const line = (icon: Parameters<typeof Icon>[0]['name'], label: string, children: React.ReactNode) => <div className="flex min-h-15 items-center gap-3 border-t border-line"><Icon name={icon} className="text-mute" /><span className="flex-1 font-semibold">{label}</span>{children}</div>
  const plusMinus = (value: string, go: (d: 1 | -1) => void, what: string) => <span className="flex items-center rounded-full bg-soft"><IconButton name="minus" label={`${what} weniger`} size={18} onClick={() => go(-1)} /><b className="min-w-16 text-center tabular-nums">{value}</b><IconButton name="plus" label={`${what} mehr`} size={18} onClick={() => go(1)} /></span>
  return (
    <Sheet label={p.name} title={p.name} onClose={onClose} actions={<IconButton name="trash" label="Löschen" className="text-bad" onClick={() => { const seq = store.do(`${p.name} gelöscht`, [{ type: 'pantry', id: p.id, patch: null }]); toast({ icon: 'trash', items: [p.name], undo: () => store.undo(seq) }); onClose() }} />}>
      <div className="grid place-items-center py-3"><Ring value={p.always ? 1 : level(p)} tone={p.always ? 'var(--blue)' : TONE[p.state]} size={150}><Pic name={p.name} size={88} /></Ring></div>
      {line('package', 'Da', plusMinus(showStock(p), onStep, 'Bestand'))}
      {line('warehouse', 'Mindestens', plusMinus(showStock({ name: p.name, ...(p.minimum && { amount: p.minimum }) }), least, 'Mindestbestand'))}
      {line('hourglass-medium', 'Haltbar bis', <input type="date" aria-label="Haltbar bis" className="field !w-42" value={p.expires ?? ''} onChange={(e) => set('Haltbarkeit geändert', { expires: e.target.value || null })} />)}
      {line('infinity', 'Immer da', <input type="checkbox" aria-label="Immer da, nie einkaufen" className="mr-2 size-7 accent-[var(--plate)]" checked={Boolean(p.always)} onChange={(e) => set('Immer da', { always: e.target.checked || null })} />)}
    </Sheet>
  )
}
