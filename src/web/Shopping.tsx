// Einkauf: die Listen aus Bring!, oben was aus der Woche noch dazukommt.
import { useEffect, useState } from 'react'
import { exportLists, listFromBring, type ListFormat } from '../core/export.ts'
import { addDays, parseLine, toIngredient } from '../core/import.ts'
import { assignTo, fixedList, moveItem, tickOff, visibleLists, type List } from '../core/lists.ts'
import { fixedMarks, fixMarks, flipMark, markNames, type Mark } from '../core/marks.ts'
import { shortSpec } from '../core/spec.ts'
import type { BringItem } from '../core/types.ts'
import { Pic } from './food.tsx'
import type { Go } from './go.ts'
import { justBought, needsForItems, needsForRange, useSend } from './shop.ts'
import { newId, store as shared, today, useStore } from './store.ts'
import { copy, Empty, Icon, IconButton, MarkPicker, MarkTags, reason, Sheet, Switch, usePress, useToast } from './ui.tsx'

const same = (a: Mark[], b: Mark[]) => a.length === b.length && a.every((m) => b.includes(m))

export function Shopping({ go }: { go: Go }) {
  const store = useStore(), toast = useToast(), send = useSend(), set = store.settings, lists = visibleLists(store.lists, set.lists, set.hiddenLists, store.main), rows = set.shopView === 'zeilen'
  const [chosen, setChosen] = useState(store.main), [text, setText] = useState(''), [marks, setMarks] = useState<Mark[]>([]), [open, setOpen] = useState<'share' | 'more'>(), [detail, setDetail] = useState<BringItem>()
  const list = lists.find((l) => l.listUuid === chosen) ?? lists.find((l) => l.listUuid === store.main) ?? lists[0], id = list?.listUuid ?? '', items = store.items.get(id), { written } = store.sent(id)
  const typed = text.trim() ? parseLine(text) : undefined
  // Was andere in Bring! ändern, meldet uns niemand. Deshalb beim Öffnen und dann jede Minute nachsehen
  useEffect(() => { void shared.loadLists() }, [])
  useEffect(() => { const look = () => { if (id && document.visibilityState === 'visible') void shared.loadList(id) }, timer = setInterval(look, 60_000); document.addEventListener('visibilitychange', look); return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) } }, [id])

  const add = async () => { if (!typed) return; const wish = marks; setText(''); setMarks([]); if (!(await send(needsForItems([toIngredient(typed)]).map((n) => ({ ...n, marks: wish })), { target: id }))) { setText((now) => now || text); setMarks(wish) } } // nichts Getipptes verlieren
  const change = async (label: string, names: string[], changed: BringItem[]) => {
    const done = store.change({ label, items: names, parts: [{ listUuid: id, changes: changed.map(tickOff) }] })
    toast({ text: label, undo: async () => store.undo(await done) })
    try { await done } catch (error) { toast({ text: reason(error), tone: 'bad' }) }
  }
  const tick = (i: BringItem) => { const name = store.catalog.label(i.itemId); void change(`${name} abgehakt`, [name], [i]) }
  const item = (i: BringItem) => { const View = rows ? Line : Tile; return <View key={i.uuid ?? i.itemId} name={store.catalog.label(i.itemId)} spec={shortSpec(i.specification, written.find((w) => w.spec === i.specification && w.itemId === i.itemId)?.dishes)} marks={i.marks} onTap={() => tick(i)} onLong={() => setDetail(i)} /> }

  if (store.backend.account && !store.backend.account.bring) return <main className="px-4 pb-28"><FromWeek go={go} /><div className="card mt-4 grid gap-4 p-5"><p className="m-0">Die Einkaufslisten kommen aus Bring!. Verbinde dein Bring!-Konto, dann siehst du sie hier.</p><button className="btn btn-go" onClick={() => void store.askBring().then((ok) => { if (ok) void store.loadLists() })}>Bring! verbinden</button></div></main>
  return (
    <main className="px-4 pb-28">
      <div className="flex items-center gap-1">
        <div className="scroll-x min-w-0 flex-1 !mr-0 py-1" role="tablist" aria-label="Listen">{lists.map((l) => { const on = l.listUuid === id, count = store.items.get(l.listUuid)?.length; return <button key={l.listUuid} role="tab" aria-selected={on} className={`chip ${on ? '!bg-plate text-white' : '!bg-card card !rounded-full'}`} onClick={() => { setChosen(l.listUuid); void store.loadList(l.listUuid) }}>{l.name}{count ? <span className={`pl-2 text-sm font-normal tabular-nums ${on ? '' : 'text-mute'}`}>{count}</span> : ''}</button> })}</div>
        <IconButton name="pencil" label="Listen verwalten" size={22} className="-mr-2 text-mute" onClick={() => go.open('lists')} />
      </div>

      <form className="relative mt-2.5" onSubmit={(e) => { e.preventDefault(); void add() }}>
        <Icon name="plus" size={22} className="absolute inset-y-0 left-4 my-auto text-blue" /><input className="field !pr-13 !pl-11" placeholder="Was fehlt?" aria-label="Artikel hinzufügen" autoComplete="off" enterKeyHint="send" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (/\n|https?:/.test(t)) { e.preventDefault(); go.paste(t, id) } }} />
        {typed && <button className="icon absolute inset-y-0 right-0.5 my-auto bg-plate text-white" aria-label={`${typed.name} hinzufügen`}><Icon name="check" size={24} /></button>}
      </form>
      {typed ? <div className="pt-2"><MarkPicker marks={marks} onFlip={(m) => setMarks(flipMark(marks, m))} /></div>
        : <button className="link gap-2" onClick={() => go.paste('', id)}><Icon name="clipboard-text" size={22} />Ganze Liste schreiben</button>}
      <FromWeek go={go} />
      <ToPantry go={go} />

      {store.trouble && <p className="card m-0 mt-3 flex items-center justify-between gap-3 px-4 py-2 text-bad" role="alert"><span>{store.trouble}</span><button className="link shrink-0" onClick={() => void (store.unlinked ? store.askBring() : Promise.resolve()).then(() => store.loadLists())}>{store.unlinked ? 'Verbinden' : 'Nochmal'}</button></p>}
      {items && items.length > 0 ? <>
        <div className={rows ? 'card mt-3 px-4' : 'tiles pt-3'}>{[...items].reverse().map(item)}</div>
        <p className="m-0 pt-3 text-sm text-mute">{rows ? 'Antippen hakt ab. Die drei Punkte öffnen Name, Menge, Liste und Markierung.' : 'Antippen hakt ab. Lange drücken öffnet Name, Menge, Liste und Markierung.'}</p>
      </> : !store.trouble && <Empty text={items ? `${list?.name ?? 'Die Liste'} ist leer` : 'Wird geladen …'} />}
      <div className="flex items-center gap-2 pt-4">
        <button className="btn flex-1" onClick={() => go.open('history')}>Verlauf</button>
        {items && items.length > 0 && <><button className="btn flex-1" onClick={() => setOpen('share')}>Teilen</button><button className="btn !px-4" aria-label="Mehr" onClick={() => setOpen('more')}><Icon name="dots-three" size={26} /></button></>}
      </div>

      {detail && <Details item={detail} from={list!} lists={lists} onClose={() => setDetail(undefined)} />}
      {open === 'share' && <Share list={list!} items={items ?? []} onClose={() => setOpen(undefined)} />}
      {open === 'more' && <Sheet label={list!.name} onClose={() => setOpen(undefined)}><button className="row text-bad" onClick={() => { setOpen(undefined); void change(`${list!.name} geleert`, items!.map((i) => store.catalog.label(i.itemId)), items!) }}>Liste leeren</button></Sheet>}
    </main>
  )
}

interface View { name: string; spec: string; marks: Mark[] | undefined; onTap: () => void; onLong: () => void }
const said = ({ name, spec, marks = [] }: View) => [name, spec, ...markNames(marks)].filter(Boolean).join(', ')
function Tile(v: View) {
  return <button className="card tile" aria-label={`${said(v)}, abhaken. Lange drücken für mehr`} {...usePress(v.onTap, v.onLong)}><Pic name={v.name} size={32} /><span className="name clamp">{v.name}</span>{v.spec && <span className="amount clamp">{v.spec}</span>}<MarkTags marks={v.marks} className="absolute top-1.5 right-1.5" /></button>
}
function Line(v: View) {
  return (
    <div className="row !gap-1">
      <button className="flex min-h-13 min-w-0 flex-1 items-center gap-3 py-1.5 leading-tight" aria-label={`${said(v)}, abhaken`} {...usePress(v.onTap, v.onLong)}><span className="size-6 shrink-0 rounded-full border-2 border-mute" /><Pic name={v.name} size={30} /><span className="min-w-0 flex-1"><span className="name">{v.name}</span>{v.spec && <span className="amount block">{v.spec}</span>}</span><MarkTags marks={v.marks} /></button>
      <IconButton name="dots-three" label={`${v.name}: Name, Menge, Liste und Markierung`} className="-mr-2 text-mute" onClick={v.onLong} />
    </div>
  )
}

// Was die Planung noch braucht: eine Zeile, antippen geht es durch
function FromWeek({ go }: { go: Go }) {
  useStore()
  const needs = needsForRange(today(), addDays(today(), 6)).needs.filter((n) => n.checked || n.state === 'home'), count = needs.filter((n) => n.checked).length
  if (!needs.length) return null
  return <button className="card mt-3 flex min-h-12 w-full items-center gap-2 px-4" onClick={() => go.check({ days: 7 })}><span className="flex-1 font-semibold">Neu aus der Woche</span><span className={count ? 'rounded-full bg-go px-2.5 py-0.5 text-sm font-bold text-white tabular-nums' : 'text-sm text-mute'}>{count || 'nichts offen'}</span><Icon name="caret-right" size={18} className="text-mute" /></button>
}

// Nur fragen, wenn etwas dabei ist, das ihr im Vorrat führt
function ToPantry({ go }: { go: Go }) {
  useStore()
  const bought = justBought()
  if (!bought.some((b) => b.item)) return null
  return <button className="card mt-2 flex min-h-12 w-full items-center gap-2 px-4" onClick={() => go.open('bought')}><span className="flex-1 font-semibold">{bought.length} gekauft, in den Vorrat?</span><Icon name="caret-right" size={18} className="text-mute" /></button>
}

// Lange gedrückt: alles zu einem Artikel, ein Knopf übernimmt es
function Details({ item, from, lists, onClose }: { item: BringItem; from: List; lists: List[]; onClose: () => void }) {
  const store = useStore(), toast = useToast(), name = store.catalog.label(item.itemId), { assign, marks: fixedMap } = store.settings, fixed = fixedList(assign, item.itemId), before = item.marks ?? [], usual = fixedMarks(fixedMap, item.itemId)
  const [called, setCalled] = useState(name), [spec, setSpec] = useState(item.specification), [to, setTo] = useState(from.listUuid), [touched, setAlways] = useState<boolean>(), always = touched ?? fixed === to // Die feste Liste ändert nur, wer den Schalter antippt
  const [marks, setMarks] = useState(before), [touchedMarks, setKeep] = useState<boolean>(), keep = touchedMarks ?? (usual.length > 0 && same(usual, marks))
  const save = async () => {
    const typed = called.replace(/\s+/g, ' ').trim(), renamed = Boolean(typed) && typed !== name, hit = store.catalog.find(typed).itemId, itemId = !renamed ? item.itemId : hit === item.itemId ? typed : hit, now = store.catalog.label(itemId) // Bekanntes bekommt so sein Bild. Führt der neue Name zum selben Artikel, gilt er wörtlich
    const text = spec.trim(), goal = lists.find((l) => l.listUuid === to)!, moved = to !== from.listUuid, wish = touched ? to : touched === false && fixed === to ? undefined : fixed, usually = touchedMarks ? marks : touchedMarks === false && same(usual, marks) ? [] : usual, seqs: number[] = []
    onClose()
    const label = moved ? `${now} auf ${goal.name}` : renamed ? `${name} heißt jetzt ${now}` : `${name} geändert`, notes: string[] = [], patch: Record<string, unknown> = {}
    if (wish !== fixed) { notes.push(wish ? `immer auf ${goal.name}` : 'ohne feste Liste'); patch.assign = assignTo(assign, itemId, wish) }
    if (!same(usually, usual)) { notes.push(usually.length ? `immer ${markNames(usually).join(' und ')}` : 'ohne feste Markierung'); patch.marks = fixMarks(fixedMap, itemId, usually) }
    const note = `${now} ${notes.join(', ')}`
    if (notes.length) seqs.push(store.do(note, [{ type: 'setting', id: 'app', patch }], { items: [now] }))
    const uuid = item.uuid && { uuid: item.uuid }
    const parts = moved || itemId !== item.itemId ? moveItem({ ...item, marks }, text, from.listUuid, to, store.items.get(to) ?? [], newId, itemId) : [{ listUuid: to, changes: [...(text === item.specification ? [] : [{ itemId: item.itemId, spec: text, ...uuid, operation: 'TO_PURCHASE' as const }]), ...(same(marks, before) ? [] : [{ itemId: item.itemId, spec: '', ...uuid, operation: 'ATTRIBUTE_UPDATE' as const, marks }])] }]
    if (!parts.some((p) => p.changes.length)) { if (seqs.length) toast({ text: note, undo: () => store.undo(...seqs) }); return }
    const done = store.change({ label, items: [now], parts })
    toast({ text: label, undo: async () => store.undo(...seqs, await done) })
    try { await done } catch (error) { await store.undo(...seqs); toast({ text: reason(error), tone: 'bad' }) }
  }
  const title = (text: string) => <p className="m-0 pt-5 pb-2 font-semibold">{text}</p>, always_ = (label: string, on: boolean, set: (on: boolean) => void) => <div className="flex min-h-14 items-center justify-between pt-2"><span>{label}</span><Switch label={label} on={on} onChange={set} /></div>
  return (
    <Sheet label={name} title={<span className="flex items-center gap-3"><Pic name={name} size={40} />{name}</span>} onClose={onClose} footer={<button className="btn btn-go w-full" onClick={() => void save()}>Fertig</button>}>
      <label className="block pb-2 font-semibold" htmlFor="name">Name</label>
      <input id="name" className="field" maxLength={120} autoComplete="off" enterKeyHint="done" value={called} onChange={(e) => setCalled(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save() }} />
      <label className="block pt-5 pb-2 font-semibold" htmlFor="menge">Menge und Zusatz</label>
      <input id="menge" className="field" maxLength={191} enterKeyHint="done" placeholder="zum Beispiel 2 l, laktosefrei" value={spec} onChange={(e) => setSpec(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save() }} />
      {title('Markierung')}<MarkPicker marks={marks} onFlip={(m) => { setMarks(flipMark(marks, m)); setKeep(touchedMarks || undefined) }} />
      {(marks.length > 0 || usual.length > 0) && always_('Immer so markieren', keep && marks.length > 0, setKeep)}
      {lists.length > 1 && <>{title('Liste')}<div className="flex flex-wrap gap-2" role="group" aria-label="Liste">{lists.map((l) => <button key={l.listUuid} className="chip" aria-pressed={to === l.listUuid} onClick={() => { setTo(l.listUuid); setAlways(touched || undefined) }}>{l.name}</button>)}</div>
        {always_('Immer auf diese Liste', always, setAlways)}</>}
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
      <pre className="mt-3 mb-0 max-h-72 overflow-auto rounded-2xl bg-soft p-4 font-sans text-sm whitespace-pre-wrap">{text}</pre>
    </Sheet>
  )
}
