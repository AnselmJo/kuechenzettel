// Einkauf: die Listen aus Bring!, oben was aus der Woche noch dazukommt.
import { useState } from 'react'
import type { Need } from '../core/demand.ts'
import { exportLists, listFromBring, type ListFormat } from '../core/export.ts'
import { addDays, parseLine, toIngredient } from '../core/import.ts'
import { assignTo, fixedList, moveItem, tickOff, visibleLists, type List } from '../core/lists.ts'
import { shortSpec } from '../core/spec.ts'
import type { BringItem } from '../core/types.ts'
import { formatAmount } from '../core/units.ts'
import { Pic } from './food.tsx'
import type { Go } from './go.ts'
import { needsForItems, needsForRange, specOf, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { copy, Empty, Icon, IconButton, reason, Sheet, Stepper, Switch, usePress, useToast } from './ui.tsx'

export function Shopping({ go }: { go: Go }) {
  const store = useStore(), toast = useToast(), send = useSend(), lists = visibleLists(store.lists, store.settings.lists, store.main)
  const [chosen, setChosen] = useState(store.main), [text, setText] = useState(''), [open, setOpen] = useState<'share' | 'more'>(), [detail, setDetail] = useState<BringItem>()
  const list = lists.find((l) => l.listUuid === chosen) ?? lists.find((l) => l.listUuid === store.main) ?? lists[0], id = list?.listUuid ?? '', items = store.items.get(id), { written } = store.sent(id)
  const typed = text.trim() ? parseLine(text) : undefined
  const add = async () => { if (!typed) return; setText(''); if (!(await send(needsForItems([toIngredient(typed)]), [], id))) setText((now) => now || text) } // nichts Getipptes verlieren
  const change = async (label: string, names: string[], changed: BringItem[]) => {
    const done = store.change({ label, items: names, parts: [{ listUuid: id, changes: changed.map(tickOff) }] })
    toast({ text: label, undo: async () => store.undo(await done) })
    try { await done } catch (error) { toast({ text: reason(error), tone: 'bad' }) }
  }
  const tick = (i: BringItem) => { const name = store.catalog.label(i.itemId); void change(`${name} abgehakt`, [name], [i]) }

  return (
    <main className="px-4 pb-28">
      <div className="flex items-center border-b border-line">
        <div className="scroll-x min-w-0 flex-1 !mx-0 !gap-5 !px-0" role="tablist" aria-label="Listen">{lists.map((l) => { const on = l.listUuid === id, count = store.items.get(l.listUuid)?.length; return <button key={l.listUuid} role="tab" aria-selected={on} className={`-mb-px min-h-12 border-b-[3px] font-semibold ${on ? 'border-blue text-blue' : 'border-transparent text-mute'}`} onClick={() => { setChosen(l.listUuid); void store.loadList(l.listUuid) }}>{l.name}{count ? <span className="pl-1.5 text-sm font-normal tabular-nums">{count}</span> : ''}</button> })}</div>
        <IconButton name="note-pencil" label="Listen verwalten" size={22} className="-mr-2.5 text-mute" onClick={() => go.open('lists')} />
      </div>

      <form className="flex items-center gap-1 pt-3" onSubmit={(e) => { e.preventDefault(); void add() }}>
        <label className="relative min-w-0 flex-1"><Icon name="plus" size={20} className="absolute top-3.5 left-3.5 text-blue" /><input className="field !pl-11" placeholder="Was fehlt?" aria-label="Artikel hinzufügen" autoComplete="off" enterKeyHint="send" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (/\n|https?:/.test(t)) { e.preventDefault(); go.paste(t, id) } }} /></label>
        {typed ? <button className="icon -mr-2.5 text-blue" aria-label={`${typed.name} hinzufügen`}><Icon name="paper-plane-tilt" fill /></button> : <IconButton name="clipboard-text" label="Ganze Liste einfügen" className="-mr-2.5 text-mute" onClick={() => go.paste('', id)} />}
      </form>
      <FromWeek key={go.preview} preview={go.preview} />

      {store.trouble && <p className="m-0 flex items-center justify-between gap-3 pt-4 text-bad" role="alert"><span>{store.trouble}</span><button className="link shrink-0" onClick={() => void store.loadLists()}>Nochmal</button></p>}
      {items && items.length > 0 ? <div className="tiles pt-4">{[...items].reverse().map((i) => <Tile key={i.uuid ?? i.itemId} name={store.catalog.label(i.itemId)} spec={shortSpec(i.specification, written.find((w) => w.spec === i.specification && w.itemId === i.itemId)?.dishes)} onTap={() => tick(i)} onLong={() => setDetail(i)} />)}</div> : !store.trouble && <Empty text={items ? `${list?.name ?? 'Die Liste'} ist leer` : 'Wird geladen …'} />}
      <div className="flex items-center justify-end gap-5 pt-2">
        <button className="link" onClick={() => go.open('history')}>Verlauf</button>
        {items && items.length > 0 && <><button className="link" onClick={() => setOpen('share')}>Teilen</button><IconButton name="dots-three" label="Mehr" className="-mr-2.5" onClick={() => setOpen('more')} /></>}
      </div>

      {detail && <Details item={detail} from={list!} lists={lists} onClose={() => setDetail(undefined)} />}
      {open === 'share' && <Share list={list!} items={items ?? []} onClose={() => setOpen(undefined)} />}
      {open === 'more' && <Sheet label={list!.name} onClose={() => setOpen(undefined)}><button className="row text-bad" onClick={() => { setOpen(undefined); void change(`${list!.name} geleert`, items!.map((i) => store.catalog.label(i.itemId)), items!) }}>Liste leeren</button></Sheet>}
    </main>
  )
}

function Tile({ name, spec, onTap, onLong }: { name: string; spec: string; onTap: () => void; onLong: () => void }) {
  return <button className="tile" aria-label={`${name}${spec && `, ${spec}`}, abhaken. Lange drücken für mehr`} {...usePress(onTap, onLong)}><Pic name={name} size={28} /><span className="name clamp">{name}</span>{spec && <span className="amount clamp">{spec}</span>}</button>
}

// Was die Woche noch braucht: zugeklappt nur eine Zahl, aufgeklappt mit Haken und Zeitraum
const HOME: Need['state'][] = ['pantry', 'staple']
function FromWeek({ preview }: { preview?: number | undefined }) {
  const send = useSend(), [days, setDays] = useState(Math.max(7, preview ?? 0)), [open, setOpen] = useState(preview !== undefined), [flips, setFlips] = useState<Record<string, boolean>>({}), [busy, setBusy] = useState(false)
  useStore()
  const { needs, removed } = needsForRange(today(), addDays(today(), days - 1)), view = needs.filter((n) => n.state !== 'sent').map((n) => ({ ...n, checked: flips[n.itemId] ?? n.checked }))
  const fresh = view.filter((n) => !HOME.includes(n.state)), home = view.filter((n) => HOME.includes(n.state)), count = view.filter((n) => n.checked).length
  if (!fresh.length && !open) return null
  const row = (n: Need) => (
    <label key={n.itemId} className="row cursor-pointer">
      <input type="checkbox" className="check" checked={n.checked} onChange={() => setFlips({ ...flips, [n.itemId]: !n.checked })} />
      <span className={`min-w-0 flex-1 py-1.5 leading-tight ${n.checked ? '' : 'text-mute'}`}>{n.name}<span className="block truncate text-sm text-mute">{[n.hint, n.dishes.join(', ')].filter(Boolean).join(' · ')}</span></span>
      <span className="max-w-[45%] text-right text-[15px] text-mute">{n.state === 'less' ? n.delta.flatMap((d) => d.amounts).map((a) => formatAmount({ ...a, value: Math.abs(a.value) })).join(' + ') : specOf(n)}</span>
    </label>
  )
  return (
    <section aria-label="Neu aus der Woche">
      <button className="mt-2 flex min-h-12 w-full items-center gap-2" aria-expanded={open} onClick={() => setOpen(!open)}><span className="flex-1 font-semibold">Neu aus der Woche</span><span className="text-mute tabular-nums">{fresh.length || ''}</span><Icon name={open ? 'caret-down' : 'caret-right'} size={18} className="text-mute" /></button>
      {open && <div className="pb-3">
        <div className="flex items-center justify-between border-t border-line"><span className="text-mute">Tage ab heute</span><Stepper label="Tage" value={days} max={28} onChange={setDays} /></div>
        {fresh.map(row)}
        {!fresh.length && <p className="m-0 border-t border-line py-3 text-mute">Alles gesendet</p>}
        {home.length > 0 && <><h3 className="m-0 border-t border-line pt-4 pb-1 text-sm font-bold text-mute">Wohl im Haus</h3>{home.map(row)}</>}
      </div>}
      {count > 0 && <button className="btn btn-go w-full" disabled={busy} onClick={async () => { setBusy(true); if (await send(view, removed)) { setFlips({}); setOpen(false) } setBusy(false) }}>{busy ? 'Wird gesendet …' : `${count} an Bring!`}</button>}
    </section>
  )
}

// Lange gedrückt: alles zu einem Artikel, ein Knopf übernimmt es
function Details({ item, from, lists, onClose }: { item: BringItem; from: List; lists: List[]; onClose: () => void }) {
  const store = useStore(), toast = useToast(), name = store.catalog.label(item.itemId), { assign } = store.settings, fixed = fixedList(assign, item.itemId)
  const [spec, setSpec] = useState(item.specification), [to, setTo] = useState(from.listUuid), [touched, setAlways] = useState<boolean>(), always = touched ?? fixed === to // Die feste Liste ändert nur, wer den Schalter antippt
  const save = async () => {
    const text = spec.trim(), goal = lists.find((l) => l.listUuid === to)!, moved = to !== from.listUuid, wish = touched ? to : touched === false && fixed === to ? undefined : fixed, seqs: number[] = []
    onClose()
    const label = moved ? `${name} auf ${goal.name}` : `${name} geändert`
    if (wish !== fixed) seqs.push(store.do(wish ? `${name} immer auf ${goal.name}` : `${name} ohne feste Liste`, [{ type: 'setting', id: 'app', patch: { assign: assignTo(assign, item.itemId, wish) } }], { items: [name] }))
    if (!moved && text === item.specification) { if (seqs.length) toast({ text: wish ? `${name} immer auf ${goal.name}` : `${name} ohne feste Liste`, undo: () => store.undo(...seqs) }); return }
    const done = store.change({ label, items: [name], parts: moved ? moveItem(item, text, from.listUuid, to, store.items.get(to) ?? [], newId) : [{ listUuid: to, changes: [{ itemId: item.itemId, spec: text, ...(item.uuid && { uuid: item.uuid }), operation: 'TO_PURCHASE' }] }] })
    toast({ text: label, undo: async () => store.undo(...seqs, await done) })
    try { await done } catch (error) { await store.undo(...seqs); toast({ text: reason(error), tone: 'bad' }) }
  }
  return (
    <Sheet label={name} title={<span className="flex items-center gap-3"><Pic name={name} size={36} />{name}</span>} onClose={onClose} footer={<button className="btn btn-go w-full" onClick={() => void save()}>Fertig</button>}>
      <label className="block pt-1 pb-1 text-[15px] text-mute" htmlFor="menge">Menge und Zusatz</label>
      <input id="menge" className="field" maxLength={191} enterKeyHint="done" placeholder="zum Beispiel 2 l, laktosefrei" value={spec} onChange={(e) => setSpec(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save() }} />
      {lists.length > 1 && <><p className="m-0 pt-5 pb-2 text-[15px] text-mute">Liste</p><div className="flex flex-wrap gap-2" role="group" aria-label="Liste">{lists.map((l) => <button key={l.listUuid} className="chip" aria-pressed={to === l.listUuid} onClick={() => { setTo(l.listUuid); setAlways(touched || undefined) }}>{l.name}</button>)}</div>
        <div className="flex min-h-13 items-center justify-between pt-3"><span>Immer auf diese Liste</span><Switch label="Immer auf diese Liste" on={always} onChange={setAlways} /></div></>}
    </Sheet>
  )
}

const FORMATS: [ListFormat, string][] = [['text', 'Text'], ['markdown', 'Abhakliste'], ['csv', 'Tabelle'], ['json', 'JSON']]
function Share({ list, items, onClose }: { list: List; items: BringItem[]; onClose: () => void }) {
  const store = useStore(), toast = useToast(), [format, setFormat] = useState<ListFormat>('text'), text = exportLists([listFromBring(list.name, items, store.catalog.label)], format)
  const share = 'share' in navigator ? () => navigator.share({ title: list.name, text }).then(onClose, () => { /* abgebrochen */ }) : undefined
  return (
    <Sheet label={`${list.name} teilen`} onClose={onClose} footer={<div className="flex gap-2"><button className={`btn flex-1 ${share ? '' : 'btn-go'}`} onClick={async () => { const ok = await copy(text); toast({ text: ok ? 'Kopiert' : 'Kopieren hat nicht geklappt' }); if (ok) onClose() }}>Kopieren</button>{share && <button className="btn btn-go flex-1" onClick={() => void share()}>Teilen</button>}</div>}>
      <div className="flex flex-wrap gap-2">{FORMATS.map(([id, name]) => <button key={id} className="chip" aria-pressed={format === id} onClick={() => setFormat(id)}>{name}</button>)}</div>
      <pre className="mt-3 mb-0 max-h-72 overflow-auto rounded-2xl bg-soft p-4 font-sans text-[15px] whitespace-pre-wrap">{text}</pre>
    </Sheet>
  )
}
