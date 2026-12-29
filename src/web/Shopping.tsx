import { useEffect, useMemo, useState } from 'react'
import type { Need } from '../core/demand.ts'
import { exportLists, listFromBring, type ListFormat } from '../core/export.ts'
import { addDays, parseLine, toIngredient, weekdayOf } from '../core/import.ts'
import type { BringItem } from '../core/types.ts'
import { formatAmount } from '../core/units.ts'
import { Bar, type Go } from './alt.tsx'
import { Pic, Plate } from './food.tsx'
import { needsForItems, needsForRange, specOf, useSend } from './shop.ts'
import { today, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { copy, Empty, Icon, IconButton, Sheet, useToast } from './alt.tsx'
import { dayLabel } from './dates.ts'

const REASON: Partial<Record<Need['state'], [SymbolName, string]>> = { pantry: ['package', 'im Haus'], staple: ['prohibit', 'Grundzutat'], sent: ['check', 'schon gesendet'] }

// Tippen zeigt Details, der Haken in der Ecke wählt ab
export function NeedTile({ need: n, onToggle, onOpen }: { need: Need; onToggle: () => void; onOpen: () => void }) {
  return (
    <div className="relative">
      <button className={`tile ${n.checked ? '' : 'off'}`} aria-label={`${n.name} ${specOf(n)}`} onClick={onOpen}><Pic name={n.name} size={46} /><span className="name clamp">{n.name}</span><span className="amount clamp">{specOf(n)}</span></button>
      <button className="absolute -top-0.5 -right-0.5 grid size-11 place-items-center" aria-label={`${n.name} ${n.checked ? 'weglassen' : 'dazunehmen'}`} aria-pressed={n.checked} onClick={onToggle}><span className={`grid size-6 place-items-center rounded-full ${n.checked ? 'bg-plate text-white' : 'border-2 border-line bg-bg text-mute'}`}><Icon name={n.checked ? 'check' : 'plus'} size={14} /></span></button>
    </div>
  )
}

export function Shopping({ go }: { go: Go }) {
  const store = useStore(), send = useSend(), toast = useToast()
  const all = Array.from({ length: 14 }, (_, i) => addDays(today(), i))
  const [span, setSpan] = useState<[string, string]>([all[0]!, all[6]!]), [first, setFirst] = useState<string>(), [flips, setFlips] = useState<Record<string, boolean>>({})
  const [lists, setLists] = useState<{ listUuid: string; name: string }[]>([]), [shown, setShown] = useState(''), [bring, setBring] = useState<BringItem[]>([])
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState<'lists' | 'days' | 'home' | 'export'>(), [need, setNeed] = useState<string>(), [item, setItem] = useState<BringItem>()
  const current = shown || store.settings.main, name = lists.find((l) => l.listUuid === current)?.name ?? ''
  useEffect(() => { void store.backend.lists().then(setLists) }, [])
  useEffect(() => { void store.backend.readList(current).then(setBring) }, [store.version, current])
  const { needs, removed } = useMemo(() => needsForRange(...span), [store.version, span])
  const view = needs.map((n) => ({ ...n, checked: flips[n.itemId] ?? n.checked }))
  const main = view.filter((n) => !REASON[n.state]), rest = view.filter((n) => REASON[n.state] && n.state !== 'sent'), back = rest.filter((n) => n.checked)
  const count = view.filter((n) => n.checked).length, detail = view.find((n) => n.itemId === need)
  const toggle = (n: Need) => setFlips((f) => ({ ...f, [n.itemId]: !n.checked }))
  const typed = text.trim() ? parseLine(text) : undefined
  const add = async () => { if (!typed) return; setText(''); await send(needsForItems([toIngredient(typed)]), [], current) }
  const whole = span[0] === all[0] && span[1] === all[6]

  return (
    <>
      <Bar go={go}><button className="flex min-h-11 items-center gap-1.5 text-lg font-extrabold" aria-haspopup="dialog" aria-label={`Liste ${name}, wechseln`} onClick={() => setOpen('lists')}>{name}<Icon name="caret-down" size={16} /></button></Bar>
      <main className="px-4 pb-44">
        <form className="flex items-center gap-2 pt-1 pb-3" onSubmit={(e) => { e.preventDefault(); void add() }}>
          <input id="artikel" className="field" placeholder="Was fehlt?" aria-label="Artikel hinzufügen" autoComplete="off" enterKeyHint="send" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/\n|https?:/.test(t)) { e.preventDefault(); go.paste(t) } }} />
          <IconButton name="clipboard-text" label="Ganze Liste einfügen" soft onClick={() => go.paste()} />
        </form>
        {typed && <button className="mb-3 flex min-h-14 w-full items-center gap-3 rounded-full bg-soft px-3 pr-4" onClick={() => void add()}><Pic name={typed.name} size={36} /><b className="min-w-0 flex-1 truncate">{typed.name}</b><span className="text-mute">{typed.amount && formatAmount(typed.amount)}</span><Icon name="plus" className="text-blue" /></button>}

        <div className="flex items-center justify-between pb-2">
          <button className="flex min-h-11 items-center gap-2 font-bold" aria-label="Tage wählen" onClick={() => { setFirst(undefined); setOpen('days') }}><Icon name="calendar-blank" className="text-blue" fill />{whole ? '7 Tage' : span[0] === span[1] ? dayLabel(span[0]) : `${Number(span[0].slice(8))}. – ${Number(span[1].slice(8))}.`}<Icon name="caret-down" size={14} /></button>
          {rest.length > 0 && <button className="flex min-h-11 items-center gap-1.5 text-mute" aria-label={`${rest.length} sind im Haus`} onClick={() => setOpen('home')}><Icon name="package" size={20} /><span className="flex opacity-60">{rest.slice(0, 3).map((n) => <Pic key={n.itemId} name={n.name} size={22} />)}</span><b>{rest.length}</b></button>}
        </div>
        {main.length + back.length > 0 ? <div className="tiles">{[...main, ...back].map((n) => <NeedTile key={n.itemId} need={n} onToggle={() => toggle(n)} onOpen={() => setNeed(n.itemId)} />)}</div> : <p className="my-1 flex items-center justify-center gap-2 rounded-[18px] bg-soft py-5 font-semibold text-good"><Icon name="check" />Alles auf Bring!</p>}

        <div className="mt-8 flex items-center justify-between"><h2 className="m-0 flex items-center gap-2 text-base font-bold"><Icon name="shopping-cart-simple" className="text-blue" fill />Bring! <span className="text-mute">{bring.length || ''}</span></h2>
          <span className="flex">{bring.length > 0 && <><IconButton name="export" label="Exportieren" onClick={() => setOpen('export')} /><IconButton name="trash" label="Liste leeren" className="-mr-2" onClick={async () => { const old = bring.map((i) => store.catalog.label(i.itemId)), undo = await store.backend.clearList(current); toast({ icon: 'trash', items: old, undo: () => void undo() }) }} /></>}</span></div>
        {bring.length ? <div className="tiles pt-1">{[...bring].reverse().map((i) => <button key={i.uuid} className="tile" style={{ background: 'var(--tint-d)' }} aria-label={`${store.catalog.label(i.itemId)} ${i.specification}`} onClick={() => setItem(i)}><Pic name={store.catalog.label(i.itemId)} size={46} /><span className="name clamp">{store.catalog.label(i.itemId)}</span><span className="amount clamp">{i.specification.split(' · ')[0]}</span></button>)}</div> : <Empty icon="basket" text="Leer." />}
      </main>
      {count > 0 && <div className="fix pointer-events-none bottom-[84px] z-10 flex justify-center"><button className="btn btn-go pointer-events-auto !min-h-14 !px-6 text-lg shadow-lg" disabled={busy} aria-label={`${count} an Bring! senden`} onClick={async () => { setBusy(true); if (await send(view, removed)) setFlips({}); setBusy(false) }}><Icon name={busy ? 'arrows-clockwise' : 'basket'} size={26} fill className={busy ? 'turn' : ''} /><span className="tabular-nums">{count}</span><Icon name="caret-right" size={16} />Bring!</button></div>}

      {detail && <Sheet label={detail.name} title={detail.name} onClose={() => setNeed(undefined)}>
        <div className="grid place-items-center gap-2 py-2"><Pic name={detail.name} size={112} /><b className="text-2xl">{specOf(detail) || 'ohne Menge'}</b>{REASON[detail.state] ? <span className="text-mute">{detail.hint ?? REASON[detail.state]![1]}</span> : detail.hint && <span className="text-mute">{detail.hint}</span>}</div>
        <div className="flex flex-wrap justify-center gap-4 py-4">{detail.dishes.map((d) => <span key={d} className="flex w-24 flex-col items-center gap-1 text-center"><Plate title={d} recipe={store.recipes.find((r) => r.title === d)} size={64} /><span className="clamp text-xs leading-tight font-medium">{d}</span></span>)}</div>
        <button className={`btn w-full ${detail.checked ? '' : 'btn-blue'}`} onClick={() => { toggle(detail); setNeed(undefined) }}><Icon name={detail.checked ? 'x' : 'plus'} />{detail.checked ? 'Weglassen' : 'Mitnehmen'}</button>
      </Sheet>}
      {item && <Sheet label="Auf Bring!" title={store.catalog.label(item.itemId)} onClose={() => setItem(undefined)}>
        <div className="grid place-items-center gap-2 py-2 pb-5"><Pic name={store.catalog.label(item.itemId)} size={112} /><b className="text-center text-xl">{item.specification || 'ohne Menge'}</b></div>
        <button className="btn btn-blue w-full" onClick={async () => { const undo = await store.backend.tick(current, item); toast({ items: [store.catalog.label(item.itemId)], undo: () => void undo() }); setItem(undefined) }}><Icon name="check" />Gekauft</button>
      </Sheet>}
      {open === 'home' && <Sheet label="Im Haus" title={<Icon name="package" size={28} />} onClose={() => setOpen(undefined)}><div className="tiles">{rest.map((n) => <div key={n.itemId}><NeedTile need={n} onToggle={() => toggle(n)} onOpen={() => toggle(n)} /><span className="mt-1 flex items-center justify-center gap-1 text-xs text-mute"><Icon name={REASON[n.state]![0]} size={14} />{REASON[n.state]![1]}</span></div>)}</div></Sheet>}
      {open === 'lists' && <Sheet label="Listen" title={<Icon name="shopping-cart-simple" size={28} />} onClose={() => setOpen(undefined)}><div className="grid grid-cols-2 gap-2.5">{lists.map((l) => <button key={l.listUuid} className={`tile justify-center ${l.listUuid === current ? 'bg-plate text-white' : ''}`} aria-pressed={l.listUuid === current} onClick={() => { setShown(l.listUuid); setOpen(undefined) }}><Icon name={/droge/i.test(l.name) ? 'storefront' : 'basket'} size={32} fill /><span className="name">{l.name}</span></button>)}</div></Sheet>}
      {open === 'days' && <Sheet label="Tage wählen" title={<Icon name="calendar-blank" size={28} />} onClose={() => setOpen(undefined)} footer={<button className="btn btn-blue w-full" onClick={() => { setFirst(undefined); setOpen(undefined) }}><Icon name="check" />Fertig</button>}>
        <div className="grid grid-cols-4 gap-2">{all.map((d) => { const e = store.plan.find((x) => x.date === d && (x.course ?? 'main') === 'main') ?? store.plan.find((x) => x.date === d), on = d >= span[0] && d <= span[1]; return <button key={d} className={`flex flex-col items-center gap-1.5 rounded-[18px] py-2.5 ${on ? 'bg-plate text-white' : 'bg-soft'}`} aria-pressed={on} aria-label={dayLabel(d)} onClick={() => { setFlips({}); if (first) { setSpan(first < d ? [first, d] : [d, first]); setFirst(undefined) } else { setSpan([d, d]); setFirst(d) } }}><b className="text-sm">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][weekdayOf(d)]} {Number(d.slice(8))}.</b>{e ? <Plate title={e.title} recipe={e.recipeId ? store.recipeMap.get(e.recipeId) : undefined} size={40} /> : <span className="size-10" />}</button> })}</div>
      </Sheet>}
      {open === 'export' && <ExportSheet items={bring} name={name} onClose={() => setOpen(undefined)} />}
    </>
  )
}

function ExportSheet({ items, name, onClose }: { items: BringItem[]; name: string; onClose: () => void }) {
  const store = useStore(), toast = useToast(), [format, setFormat] = useState<ListFormat>('text')
  const text = exportLists([listFromBring(name, items, store.catalog.label)], format)
  const formats: [ListFormat, SymbolName, string][] = [['text', 'sparkle', 'KI'], ['markdown', 'list-checks', 'Abhaken'], ['csv', 'table', 'Tabelle'], ['json', 'code', 'JSON']]
  return (
    <Sheet label="Exportieren" title={<Icon name="export" size={28} />} onClose={onClose} footer={<button className="btn btn-blue w-full" onClick={async () => toast({ icon: 'copy', text: (await copy(text)) ? 'Kopiert' : 'Bitte von Hand markieren' })}><Icon name="copy" />Kopieren</button>}>
      <div className="grid grid-cols-4 gap-2">{formats.map(([k, icon, label]) => <button key={k} className={`flex flex-col items-center gap-1 rounded-[18px] py-3 text-xs font-semibold ${format === k ? 'bg-plate text-white' : 'bg-soft'}`} aria-pressed={format === k} onClick={() => setFormat(k)}><Icon name={icon} size={26} />{label}</button>)}</div>
      <pre className="mt-3 mb-0 max-h-72 overflow-auto rounded-2xl bg-soft p-4 text-sm whitespace-pre-wrap">{text}</pre>
    </Sheet>
  )
}
