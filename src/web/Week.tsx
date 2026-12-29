import { useState } from 'react'
import { COURSES, courseName, guessCourse, order, type Course } from '../core/course.ts'
import { addDays, isCookidoo, weekdayOf } from '../core/import.ts'
import { consumption } from '../core/pantry.ts'
import { seasonal } from '../core/season.ts'
import { fillEmptyDays } from '../core/suggest.ts'
import type { PlanEntry } from '../core/types.ts'
import { Bar, type Go } from './alt.tsx'
import { Plate, tint } from './food.tsx'
import { RecipeCard } from './Recipes.tsx'
import { SeasonStrip, thisMonth } from './Season.tsx'
import { nextDays, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { Avatar, Icon, IconButton, Sheet, Stepper, useToast } from './alt.tsx'

const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
const MON = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const short = (iso: string) => `${Number(iso.slice(8))}. ${MON[Number(iso.slice(5, 7)) - 1]}`
export const dayLabel = (iso: string) => `${LONG[weekdayOf(iso)]}, ${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.`
const COURSE_ICON: Record<Course, SymbolName> = { breakfast: 'coffee', starter: 'bowl-food', main: 'fork-knife', side: 'bread', dessert: 'ice-cream' }
const byCourse = (a: PlanEntry, b: PlanEntry) => order(a.course) - order(b.course)

// Kleines Topf-Zeichen: öffnet das Rezept direkt in Cookidoo
export const CookidooLink = ({ url, className = '' }: { url: string; className?: string }) => (
  <a className={`grid size-11 place-items-center ${className}`} href={url} target="_blank" rel="noreferrer" aria-label="In Cookidoo öffnen" title="In Cookidoo öffnen" onClick={(e) => e.stopPropagation()}><span className="grid size-8 place-items-center rounded-full bg-bg text-good shadow-sm"><Icon name="cooking-pot" size={20} fill /></span></a>
)

export function Week({ go }: { go: Go }) {
  const store = useStore(), toast = useToast(), send = useSend()
  const [page, setPage] = useState(0), [open, setOpen] = useState<string>(), [idea, setIdea] = useState<PlanEntry>(), [pick, setPick] = useState<{ date: string | null; course?: Course }>(), [moving, setMoving] = useState<{ ids: string[]; title: string }>(), [busy, setBusy] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), page * 7 + i))
  const on = (date: string) => store.plan.filter((e) => e.date === date).sort(byCourse)
  const { needs, removed } = nextDays(), count = needs.filter((n) => n.checked).length

  // Ein Gericht tauscht mit dem gleichen Gang, ein ganzer Tag mit dem ganzen Tag
  const moveTo = (date: string) => {
    const mine = store.plan.filter((e) => moving!.ids.includes(e.id)), from = mine[0]!.date, there = on(date).filter((e) => !moving!.ids.includes(e.id))
    const whole = from !== null && mine.length === on(from).length && mine.length > 1
    const back = from === date ? [] : there.filter((t) => whole || mine.some((m) => order(m.course) === order(t.course)))
    setMoving(undefined)
    if (from === date) return
    const seq = store.do(`${moving!.title} verschoben`, [...mine.map((e) => ({ type: 'plan', id: e.id, patch: { date } })), ...back.map((e) => ({ type: 'plan', id: e.id, patch: { date: from } }))])
    toast({ icon: 'arrows-left-right', text: SHORT[weekdayOf(date)]!, undo: () => store.undo(seq) })
  }
  const plan = (title: string, recipeId?: string, ideaId?: string) => {
    const r = recipeId ? store.recipeMap.get(recipeId) : undefined, date = pick!.date
    const course = pick!.course ?? r?.course ?? guessCourse(title, r?.tags, date ? on(date).map((e) => e.course) : [])
    const by = store.backend.me.id
    const seq = store.do(`${title} geplant`, [{ type: 'plan', id: ideaId ?? newId(), patch: { title, date, course, by, ...(recipeId && { recipeId, servings: store.settings.servings }) } }])
    toast({ icon: date ? 'calendar-blank' : 'lightbulb', text: title, undo: () => store.undo(seq) })
  }
  const gaps = fillEmptyDays(days.filter((d) => d >= today()), store.plan, store.recipes.filter((r) => (r.course ?? 'main') === 'main'))
  const fill = () => {
    const seq = store.do('Leere Tage gefüllt', gaps.map((s) => ({ type: 'plan', id: s.ideaId ?? newId(), patch: { date: s.date, ...(!s.ideaId && { title: s.title, recipeId: s.recipeId, servings: store.settings.servings, course: 'main' }) } })))
    toast({ icon: 'shuffle', text: gaps.map((s) => s.title).join(', '), undo: () => store.undo(seq) })
  }

  const card = (date: string, hero: boolean) => {
    const list = on(date), main = list.find((e) => (e.course ?? 'main') === 'main') ?? list[0], others = list.filter((e) => e !== main)
    const r = main?.recipeId ? store.recipeMap.get(main.recipeId) : undefined, now = date === today()
    const label = now ? <span className="font-sign text-[26px] leading-none">Heute</span> : <span className="text-[17px] leading-none font-extrabold">{SHORT[weekdayOf(date)]}</span>
    const head = <span className="flex items-baseline gap-1.5">{label}<span className="text-[15px] tabular-nums opacity-70">{Number(date.slice(8))}.</span></span>
    const tap = () => { if (moving) moveTo(date); else if (list.length) setOpen(date); else setPick({ date }) }
    if (!main) return <button key={date} className={`flex flex-col rounded-[22px] border-2 border-dashed border-line p-3.5 ${hero ? 'col-span-2 min-h-32' : 'min-h-45'} ${moving ? 'aim' : ''}`} aria-label={`${dayLabel(date)}, frei`} onClick={tap}>{head}<span className="grid flex-1 place-items-center self-center text-blue"><Icon name="plus" size={36} /></span></button>
    const extras = others.length > 0 && <span className="flex">{others.slice(0, 3).map((e, i) => <span key={e.id} className={`rounded-full ring-3 ${i ? '-ml-2' : ''}`} style={{ '--tw-ring-color': tint(main.title) } as React.CSSProperties}><Plate title={e.title} recipe={e.recipeId ? store.recipeMap.get(e.recipeId) : undefined} size={hero ? 46 : 38} /></span>)}</span>
    const cook = main.cook && <Avatar who={store.member(main.cook)} size={hero ? 34 : 28} />
    const plate = <span className={`relative ${main.cooked ? 'off' : ''}`}><Plate title={main.title} recipe={r} size={hero ? 136 : 96} /></span>
    const link = r?.url && isCookidoo(r.url) && !moving ? <CookidooLink url={r.url} className="absolute" /> : null
    return (
      <div key={date} className={`relative rounded-[22px] ${hero ? 'col-span-2' : ''} ${moving ? 'aim' : ''}`} style={{ background: tint(main.title) }}>
        <button className={`flex w-full p-3.5 ${hero ? 'min-h-43 items-center gap-3' : 'min-h-45 flex-col'}`} aria-label={`${dayLabel(date)}: ${list.map((e) => e.title).join(', ')}`} onClick={tap}>
          {hero ? <>
            <span className="flex min-w-0 flex-1 flex-col gap-2 self-stretch">{head}<span className="mt-auto text-[21px] leading-tight font-bold text-balance">{main.title}</span><span className="flex min-h-9 items-center gap-2.5">{cook}{extras}</span></span>{plate}
          </> : <>
            <span className="flex w-full items-start justify-between">{head}{cook}</span>
            <span className="relative -mt-1 self-center">{plate}{extras && <span className="absolute -right-6 -bottom-1.5">{extras}</span>}</span>
            <span className="name clamp mt-auto w-full pt-2 !text-[15px]">{main.title}</span>
          </>}
        </button>
        {link && <span className={`absolute ${hero ? 'right-14 bottom-13' : 'bottom-24 left-12'}`}>{link}</span>}
      </div>
    )
  }

  return (
    <>
      <Bar go={go}>
        <IconButton name="caret-left" label="Frühere Tage" size={20} onClick={() => setPage(page - 1)} />
        <button className="min-h-11 text-center font-bold tabular-nums" aria-label="Zu heute" onClick={() => setPage(0)}>{short(days[0]!)} – {short(days[6]!)}</button>
        <IconButton name="caret-right" label="Spätere Tage" size={20} onClick={() => setPage(page + 1)} />
      </Bar>
      <main className="px-4 pb-48">
        <div className="grid grid-cols-2 gap-2.5">{days.map((d, i) => card(d, i === 0))}</div>
        <div className="scroll-x items-start pt-5 pb-1" role="group" aria-label="Ideen">
          <span className="grid h-16 w-7 place-items-center text-warn"><Icon name="lightbulb" size={26} fill /></span>
          {store.plan.filter((e) => !e.date).map((e) => <button key={e.id} className="flex w-20 flex-col items-center gap-1 text-center" onClick={() => setIdea(e)}><Plate title={e.title} recipe={e.recipeId ? store.recipeMap.get(e.recipeId) : undefined} size={64} /><span className="clamp text-xs leading-tight font-medium">{e.title}</span></button>)}
          <button className="grid size-16 place-items-center rounded-full border-2 border-dashed border-line text-blue" aria-label="Idee merken" onClick={() => setPick({ date: null })}><Icon name="plus" /></button>
          {gaps.length > 0 && <button className="grid size-16 place-items-center rounded-full bg-soft text-blue" aria-label="Leere Tage füllen" title="Leere Tage füllen" onClick={fill}><Icon name="shuffle" /></button>}
        </div>
        <div className="pt-4"><SeasonStrip go={go} /></div>
      </main>

      {moving ? <div className="fix pointer-events-none bottom-[84px] z-20 flex justify-center"><div className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#14241b] py-1.5 pr-1.5 pl-4 font-bold text-white shadow-lg"><Icon name="arrows-left-right" />Wohin?<IconButton name="x" label="Abbrechen" className="bg-white/15" onClick={() => setMoving(undefined)} /></div></div>
        : count > 0 && <div className="fix pointer-events-none bottom-[84px] z-20 flex justify-center"><button className="btn btn-go pointer-events-auto !min-h-14 !px-6 text-lg shadow-lg" disabled={busy} aria-label={`${count} Zutaten an Bring! senden`} onClick={async () => { if (!store.settings.quickSend) return go.tab('shopping'); setBusy(true); await send(needs, removed); setBusy(false) }}><Icon name={busy ? 'arrows-clockwise' : 'basket'} size={26} fill className={busy ? 'turn' : ''} /><span className="tabular-nums">{count}</span><Icon name="caret-right" size={16} />Bring!</button></div>}

      {open && <DaySheet date={open} list={on(open)} go={go} onClose={() => setOpen(undefined)} onAdd={(course) => setPick({ date: open, course })} onMove={(ids, title) => { setOpen(undefined); setMoving({ ids, title }) }} />}
      {idea && <Sheet label={idea.title} title={idea.title} onClose={() => setIdea(undefined)}><div className="grid place-items-center gap-5 pt-2"><Plate title={idea.title} recipe={idea.recipeId ? store.recipeMap.get(idea.recipeId) : undefined} size={150} /><div className="flex gap-3">
        <button className="btn btn-blue" onClick={() => { setMoving({ ids: [idea.id], title: idea.title }); setIdea(undefined) }}><Icon name="calendar-plus" />Einplanen</button>
        {idea.recipeId && <IconButton name="book-open" label="Rezept" soft className="!size-12" onClick={() => { go.recipe(idea.recipeId!); setIdea(undefined) }} />}
        <IconButton name="trash" label="Löschen" soft className="!size-12 text-bad" onClick={() => { const seq = store.do(`${idea.title} entfernt`, [{ type: 'plan', id: idea.id, patch: null }]); toast({ icon: 'trash', text: idea.title, undo: () => store.undo(seq) }); setIdea(undefined) }} />
      </div></div></Sheet>}
      {pick && <Picker pick={pick} onClose={() => setPick(undefined)} onPick={(...args) => { plan(...args); setPick(undefined) }} />}
    </>
  )
}

// Ein Tag mit allen Gängen. Das Hauptgericht ist offen, die anderen klappt man auf.
function DaySheet({ date, list, go, onClose, onAdd, onMove }: { date: string; list: PlanEntry[]; go: Go; onClose: () => void; onAdd: (c: Course) => void; onMove: (ids: string[], title: string) => void }) {
  const store = useStore(), toast = useToast()
  const [open, setOpen] = useState(() => (list.find((e) => (e.course ?? 'main') === 'main') ?? list[0])?.id)
  const set = (e: PlanEntry, label: string, patch: Record<string, unknown> | null) => store.do(label, [{ type: 'plan', id: e.id, patch }])
  const cooked = (e: PlanEntry) => {
    if (e.cooked) return void set(e, `${e.title} doch nicht gekocht`, { cooked: null })
    const r = e.recipeId ? store.recipeMap.get(e.recipeId) : undefined
    const use = r ? consumption(r, e.servings && r.servings ? e.servings / r.servings : 1, store.pantry, store.catalog) : []
    const seq = store.do(`${e.title} gekocht`, [{ type: 'plan', id: e.id, patch: { cooked: true } }, ...(r ? [{ type: 'recipe', id: r.id, patch: { lastCooked: today() } }] : []), ...use.map((u) => ({ type: 'pantry', id: u.id, patch: u.patch as Record<string, unknown> }))])
    toast({ text: use.length ? 'Vorräte angepasst' : 'Guten Appetit', items: use.map((u) => u.name), undo: () => store.undo(seq) })
  }
  return (
    <Sheet label={dayLabel(date)} title={dayLabel(date)} onClose={onClose} actions={list.length > 1 && <IconButton name="arrows-left-right" label="Ganzen Tag verschieben" soft onClick={() => onMove(list.map((e) => e.id), LONG[weekdayOf(date)]!)} />}>
      {list.map((e) => {
        const r = e.recipeId ? store.recipeMap.get(e.recipeId) : undefined, big = open === e.id
        return (
          <section key={e.id} className="mb-2.5 rounded-[22px] p-3" style={{ background: tint(e.title) }}>
            <div className="flex items-center gap-3">
              <button className="flex min-w-0 flex-1 items-center gap-3" aria-expanded={big} onClick={() => setOpen(big ? undefined : e.id)}>
                <span className={e.cooked ? 'off' : ''}><Plate title={e.title} recipe={r} size={big ? 92 : 56} /></span>
                <span className="min-w-0"><span className="flex items-center gap-1.5 text-sm opacity-75"><Icon name={COURSE_ICON[e.course ?? 'main']} size={16} />{courseName(e.course)}</span><span className="block text-[17px] leading-tight font-bold">{e.title}</span></span>
              </button>
              {r?.url && isCookidoo(r.url) ? <CookidooLink url={r.url} /> : null}
            </div>
            {big && <div className="mt-3 flex flex-wrap items-center justify-between gap-y-2">
              {r ? <Stepper label="Portionen" icon="users" value={e.servings ?? r.servings ?? 4} onChange={(servings) => set(e, 'Portionen geändert', { servings })} /> : <span />}
              <span className="flex gap-1" role="group" aria-label="Wer kocht?">{store.members.map((m) => <button key={m.id} className={`grid size-11 place-items-center rounded-full ${e.cook === m.id ? 'bg-plate' : 'opacity-45'}`} aria-label={`${m.name} kocht`} aria-pressed={e.cook === m.id} onClick={() => set(e, 'Koch gewählt', { cook: e.cook === m.id ? null : m.id })}><Avatar who={m} size={36} /></button>)}</span>
              <span className="flex w-full justify-between pt-1">
                <IconButton name="check" label="Gekocht" pressed={Boolean(e.cooked)} className={e.cooked ? 'bg-good !text-bg' : 'bg-bg'} onClick={() => cooked(e)} />
                {r && <IconButton name="book-open" label="Rezept" className="bg-bg" onClick={() => go.recipe(r.id)} />}
                <IconButton name="arrows-left-right" label="Verschieben oder tauschen" className="bg-bg" onClick={() => onMove([e.id], e.title)} />
                <IconButton name="lightbulb" label="Zu den Ideen legen" className="bg-bg" onClick={() => { const seq = set(e, `${e.title} zu den Ideen`, { date: null }); toast({ icon: 'lightbulb', text: e.title, undo: () => store.undo(seq) }); if (list.length === 1) onClose() }} />
                <IconButton name="trash" label="Entfernen" className="bg-bg text-bad" onClick={() => { const seq = set(e, `${e.title} entfernt`, null); toast({ icon: 'trash', text: e.title, undo: () => store.undo(seq) }); if (list.length === 1) onClose() }} />
              </span>
            </div>}
          </section>
        )
      })}
      <div className="mt-4 grid grid-cols-5 gap-1">{COURSES.map((c) => <button key={c.id} className="flex flex-col items-center gap-1 text-center text-xs font-medium text-mute" aria-label={`${c.name} hinzufügen`} onClick={() => onAdd(c.id)}><span className="relative grid size-13 place-items-center rounded-full bg-soft text-blue"><Icon name={COURSE_ICON[c.id]} size={26} /><span className="absolute -top-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-plate text-white"><Icon name="plus" size={12} /></span></span>{c.name === 'Hauptgericht' ? 'Haupt' : c.name}</button>)}</div>
    </Sheet>
  )
}

const QUICK = ['Reste', 'Auswärts', 'Brotzeit', 'Kochfrei']
function Picker({ pick, onClose, onPick }: { pick: { date: string | null; course?: Course }; onClose: () => void; onPick: (title: string, recipeId?: string, ideaId?: string) => void }) {
  const store = useStore(), [q, setQ] = useState(''), month = thisMonth()
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase())
  const ideas = pick.date && !q ? store.plan.filter((e) => !e.date) : []
  // Passender Gang zuerst, dann was Saison hat, dann lange nicht Gekochtes
  const score = (r: (typeof store.recipes)[number]) => ((r.course ?? 'main') === (pick.course ?? 'main') ? 0 : 4) + (seasonal(r.ingredients, month).length ? 0 : 2) + (r.lastCooked ? 1 : 0)
  const recipes = store.recipes.filter((r) => !r.blocked && match(`${r.title} ${r.tags?.join(' ')} ${r.ingredients.map((i) => i.name).join(' ')}`)).sort((a, b) => score(a) - score(b))
  return (
    <Sheet label="Gericht wählen" title={<span className="flex items-center gap-2">{pick.course && <Icon name={COURSE_ICON[pick.course]} size={26} />}{pick.date ? dayLabel(pick.date) : <Icon name="lightbulb" size={28} fill className="text-warn" />}</span>} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) onPick(q.trim()) }}><input id="gericht" className="field" placeholder="Suchen oder eintippen" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" enterKeyHint="done" /></form>
      {q.trim() ? <button className="mt-3 flex min-h-14 w-full items-center gap-3 rounded-full bg-soft px-2 pr-4 font-bold" onClick={() => onPick(q.trim())}><Plate title={q.trim()} size={44} /><span className="min-w-0 flex-1 truncate">{q.trim()}</span><Icon name="plus" className="text-blue" /></button>
        : <div className="scroll-x pt-4">{[...ideas.map((e) => ({ title: e.title, recipeId: e.recipeId, id: e.id })), ...QUICK.map((title) => ({ title, recipeId: undefined, id: undefined }))].map((x) => <button key={x.title} className="relative flex w-19 flex-col items-center gap-1 text-center" onClick={() => onPick(x.title, x.recipeId, x.id)}><Plate title={x.title} recipe={x.recipeId ? store.recipeMap.get(x.recipeId) : undefined} size={60} />{x.id && <span className="absolute top-0 right-1 grid size-6 place-items-center rounded-full bg-bg text-warn"><Icon name="lightbulb" size={16} fill /></span>}<span className="clamp text-xs leading-tight font-medium">{x.title}</span></button>)}</div>}
      <div className="mt-5 grid grid-cols-2 gap-x-2.5 gap-y-4">{recipes.map((r) => <RecipeCard key={r.id} recipe={r} onClick={() => onPick(r.title, r.id)} />)}</div>
    </Sheet>
  )
}
