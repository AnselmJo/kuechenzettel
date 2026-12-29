// Vorrat als Liste: was bald weg muss, was fehlt, was da ist. Plus und minus sofort, antippen zeigt alles.
import { useRef, useState } from 'react'
import { parseLine } from '../core/import.ts'
import { nameKey } from '../core/names.ts'
import { expiring, expiryText, missing, shelves } from '../core/pantry.ts'
import { onePack, showStock, stateOf, step } from '../core/stock.ts'
import type { Amount, PantryItem } from '../core/types.ts'
import { formatAmount, readAmount, sameKind } from '../core/units.ts'
import { Pic } from './food.tsx'
import type { Go } from './go.ts'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { Empty, Icon, IconButton, Sheet, Switch, useToast } from './ui.tsx'

export function Pantry({ go: _go }: { go: Go }) {
  const store = useStore(), send = useSend(), toast = useToast(), [text, setText] = useState(''), [edit, setEdit] = useState<string>(), [busy, setBusy] = useState(false)
  const { expiryDays, symbols } = store.settings, now = today(), groups = shelves(store.pantry, now, expiryDays), ending = new Set(expiring(store.pantry, now, expiryDays)), item = store.pantry.find((p) => p.id === edit)
  // Was schon auf irgendeiner Liste steht, wird nicht noch einmal gesendet
  const listed = new Set([...store.items.values()].flat().map((i) => nameKey(i.itemId))), onList = (p: { name: string }) => listed.has(nameKey(store.catalog.find(p.name).itemId))
  const open = missing(groups.missing).filter((i) => !onList(i))
  const change = useStep()
  const add = () => {
    const got = parseLine(text)
    if (!got) return
    const known = store.pantry.find((p) => nameKey(store.catalog.find(p.name).itemId) === nameKey(store.catalog.find(got.name).itemId))
    // Ohne Angabe zählt eine übliche Packung, sonst wird addiert
    const more = got.amount ?? onePack(got.name), amount = known?.amount && sameKind(known.amount, more) ? { ...known.amount, value: known.amount.value + more.value } : more, name = known?.name ?? got.name
    const seq = store.do(`${name} im Vorrat`, [{ type: 'pantry', id: known?.id ?? newId(), patch: { name, amount, state: stateOf(amount, known?.minimum) } }])
    setText(''); toast({ text: `${name}, ${formatAmount(amount)} im Vorrat`, undo: () => store.undo(seq) })
  }

  const row = (p: PantryItem) => {
    const soon = ending.has(p) && expiryText(p.expires!, now), lacks = groups.missing.includes(p)
    const notes = [soon && <Hint key="s" icon="hourglass-medium" symbols={symbols} tone="text-warn">{soon}</Hint>, lacks && onList(p) ? <Hint key="l" icon="shopping-cart-simple" symbols={symbols}>auf der Liste</Hint> : lacks && p.minimum && p.state !== 'out' && <span key="m">mindestens {formatAmount(p.minimum).replace(' ', '\u00a0')}</span>].filter(Boolean)
    return (
      <li key={p.id} className="row !gap-1">
        <button className="flex min-h-13 min-w-0 flex-1 items-center gap-3 py-1.5 leading-tight" aria-label={`${p.name}${p.always ? ', immer da' : `, ${showStock(p)}`}, öffnen`} onClick={() => setEdit(p.id)}>
          {symbols && <Pic name={p.name} size={28} />}
          <span className="min-w-0 flex-1 wrap-anywhere hyphens-auto">{p.name}{notes.length > 0 && <span className="flex flex-wrap gap-x-3 pt-0.5 text-sm text-mute">{notes}</span>}</span>
        </button>
        {p.always ? <Hint icon="infinity" symbols={symbols}>immer da</Hint> : <span className="-mr-2.5 flex items-center">
          <IconButton name="minus" label={`${p.name} weniger`} size={18} className="text-blue" onClick={() => change(p, -1)} />
          <span className={`min-w-15 text-center whitespace-nowrap tabular-nums ${p.state === 'out' ? 'text-bad' : ''}`}>{showStock(p)}</span>
          <IconButton name="plus" label={`${p.name} mehr`} size={18} className="text-blue" onClick={() => change(p, 1)} />
        </span>}
      </li>
    )
  }
  const group = (title: string, list: PantryItem[], button?: React.ReactNode) => list.length > 0 && <section aria-label={title}><div className="flex min-h-14 items-end justify-between pt-4 pb-2"><h2 className="m-0 text-lg font-bold">{title}</h2>{button}</div><ul className="card m-0 list-none px-3 py-0">{list.map(row)}</ul></section>

  return (
    <main className="px-4 pb-44">
      <form className="relative" onSubmit={(e) => { e.preventDefault(); add() }}>
        <Icon name="plus" size={22} className="absolute top-4 left-4 text-blue" /><input className="field !pl-12" placeholder="Reis 1 kg" aria-label="In den Vorrat" autoComplete="off" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />
        {text.trim() && <button className="icon absolute top-1 right-1 text-blue" aria-label="Hinzufügen"><Icon name="check" size={22} /></button>}
      </form>
      {group('Bald verbrauchen', groups.soon)}
      {group('Fehlt', groups.missing, open.length > 0 && <button className="min-h-12 rounded-full bg-go px-5 font-bold text-white" disabled={busy} onClick={async () => { setBusy(true); await send(needsForItems(open)); setBusy(false) }}>{busy ? 'Wird gesendet …' : `${open.length} an Bring!`}</button>)}
      {group('Da', groups.rest)}
      {!store.pantry.length && <Empty text="Trag oben ein, was ihr zu Hause habt." />}
      {item && <Details key={item.id} item={item} onClose={() => setEdit(undefined)} />}
    </main>
  )
}

// Zeichen und Wort zusammen. Die Zeichen lassen sich in den Einstellungen ausblenden
const Hint = ({ icon, symbols, tone = '', children }: { icon: SymbolName; symbols: boolean; tone?: string; children: React.ReactNode }) => <span className={`flex items-center gap-1 text-sm whitespace-nowrap ${tone || 'text-mute'}`}>{symbols && <Icon name={icon} size={17} />}{children}</span>

// Mehrmals plus oder minus nacheinander ist eine Änderung: „Zurück“ nimmt alle zurück
function useStep() {
  const store = useStore(), toast = useToast(), run = useRef<{ id: string; at: number; seqs: number[] }>(undefined)
  return (p: PantryItem, direction: 1 | -1) => {
    const patch = step(p, direction), seq = store.do(`${p.name} geändert`, [{ type: 'pantry', id: p.id, patch }]), last = run.current
    const seqs = last?.id === p.id && Date.now() - last.at < 8000 ? [...last.seqs, seq] : [seq]
    run.current = { id: p.id, at: Date.now(), seqs }
    toast({ text: `${p.name}: ${showStock({ name: p.name, ...(patch.amount && { amount: patch.amount }) })}`, undo: () => { run.current = undefined; return store.undo(...seqs) } })
  }
}

function Details({ item: p, onClose }: { item: PantryItem; onClose: () => void }) {
  const store = useStore(), toast = useToast(), { symbols } = store.settings
  const set = (label: string, patch: Record<string, unknown>) => { const seq = store.do(label, [{ type: 'pantry', id: p.id, patch }]); toast({ text: label, undo: () => store.undo(seq) }) }
  const amount = (a: Amount | null) => set(`${p.name} geändert`, { amount: a, state: stateOf(a ?? undefined, p.minimum) })
  const minimum = (a: Amount | null) => set(a ? `${p.name}: mindestens ${formatAmount(a)}` : `${p.name} ohne Mindestbestand`, { minimum: a, state: stateOf(p.amount, a ?? undefined) })
  const line = (icon: SymbolName, label: string, children: React.ReactNode) => <div className="row !gap-3">{symbols && <Icon name={icon} size={22} className="text-mute" />}<span className="flex-1">{label}</span>{children}</div>
  return (
    <Sheet label={p.name} title={<span className="flex items-center gap-3">{symbols && <Pic name={p.name} size={36} />}{p.name}</span>} onClose={onClose}>
      {line('infinity', 'Immer da', <Switch label="Immer da, nie einkaufen" on={Boolean(p.always)} onChange={(on) => set(on ? `${p.name} ist immer da` : `${p.name} wird wieder gezählt`, { always: on || null })} />)}
      {!p.always && line('package', 'Menge', <AmountField name={p.name} label="Menge" value={p.amount} onChange={amount} />)}
      {!p.always && line('warehouse', 'Mindestens', <AmountField name={p.name} label="Mindestbestand" value={p.minimum} onChange={minimum} />)}
      {line('hourglass-medium', 'Haltbar bis', <input type="date" aria-label="Haltbar bis" className="field !w-42 text-right" value={p.expires ?? ''} onChange={(e) => set(`${p.name}: Haltbarkeit geändert`, { expires: e.target.value || null })} />)}
      <button className="row text-bad" onClick={() => { const seq = store.do(`${p.name} gelöscht`, [{ type: 'pantry', id: p.id, patch: null }]); onClose(); toast({ text: `${p.name} gelöscht`, undo: () => store.undo(seq) }) }}>Löschen</button>
    </Sheet>
  )
}

// Minus und plus in üblichen Schritten, oder die Menge eintippen: „750 g“
function AmountField({ name, label, value, onChange }: { name: string; label: string; value: Amount | undefined; onChange: (a: Amount | null) => void }) {
  const shown = value ? formatAmount(value) : '', item = { name, ...(value && { amount: value }) }
  const read = (e: React.FocusEvent<HTMLInputElement>) => {
    const text = e.target.value.trim(), got = text ? readAmount(text) : undefined
    if (text === shown) return
    if (!text || /^0([,.]0*)?(\s|$)/.test(text)) return onChange(null)
    if (!got || got.rest.trim()) { e.target.value = shown; return } // keine Menge: lieber nichts ändern
    onChange(got.amount.value > 0 ? got.amount : null)
  }
  return (
    <span className="-mr-2.5 flex items-center">
      <IconButton name="minus" label={`${label} weniger`} size={18} className="text-blue" onClick={() => onChange(step(item, -1).amount)} />
      <input key={shown} className="h-11 w-22 rounded-xl border-0 bg-soft text-center tabular-nums" aria-label={label} placeholder="keine" enterKeyHint="done" defaultValue={shown} onBlur={read} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <IconButton name="plus" label={`${label} mehr`} size={18} className="text-blue" onClick={() => onChange(step(item, 1).amount)} />
    </span>
  )
}
