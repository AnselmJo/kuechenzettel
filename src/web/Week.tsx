// Die Woche: ein Tag, eine Karte. In der Zeile tippen, Eingabetaste springt zum nächsten freien Tag.
import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { courseName, order } from '../core/course.ts'
import type { Diet } from '../core/diet.ts'
import { readDish, suggest, type Suggested } from '../core/dishes.ts'
import { ideas as ideasFor } from '../core/ideas.ts'
import { linkTitle, moveDishes, nextFree, planDish, weekDays, type NewDish } from '../core/plan.ts'
import { fillEmptyDays } from '../core/suggest.ts'
import type { PlanEntry } from '../core/types.ts'
import { dayLabel, daysUntil, longDay, SHORT, shortDate, thisMonth } from './dates.ts'
import { IDEAS, type Go } from './go.ts'
import { hintOpen, hintSeen } from './install.ts'
import { fillLinks, loading } from './links.ts'
import { needsForRange } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { Avatar, Icon, IconButton, LinkOut, Swipe, Thumb, useToast } from './ui.tsx'
import { weekdayOf } from '../core/import.ts'

export function Week({ go }: { go: Go }) {
  const store = useStore(), toast = useToast(), now = today(), s = store.settings
  const [page, setPage] = useState(() => (go.day ? Math.max(0, Array.from({ length: 12 }, (_, i) => i).findIndex((i) => weekDays(now, i, s.weekStart).includes(go.day!))) : 0))
  const [hint, setHint] = useState(hintOpen), seen = () => { hintSeen(); setHint(false) }
  const days = weekDays(now, page, s.weekStart), { placing, typing } = go
  const on = (date: string) => store.plan.filter((e) => e.date === date).sort((a, b) => order(a.course) - order(b.course))
  const ideas = store.plan.filter((e) => !e.date), gaps = fillEmptyDays(days.filter((d) => d >= now), store.plan, store.recipes.filter((r) => (r.course ?? 'main') === 'main'))
  const fresh = s.suggest ? ideasFor({ recipes: store.recipes, plan: store.plan, today: now, diet: s.diet as Diet, month: thisMonth(), hidden: s.noIdeas, count: 3 }) : []
  // Alles, was von heute bis zum Ende der gezeigten Woche noch nicht bei Bring! ist
  const count = days[6]! < now ? 0 : needsForRange(now, days[6]!).needs.filter((n) => n.checked).length

  const plan = (dish: NewDish, date: string | null) => {
    const { title, records } = planDish(dish, date, date ? on(date).map((e) => e.course) : [], { recipes: store.recipes, servings: s.servings, by: store.backend.me.id, newId })
    const seq = store.do(date ? `${title} geplant` : `${title} gemerkt`, records)
    fillLinks(records)
    toast({ text: date ? `${title} am ${longDay(date)}` : `${title} gemerkt`, undo: () => store.undo(seq) })
  }
  // stay: am selben Tag bleiben. Nur so bleibt die Tastatur offen: das neue Feld bekommt den Cursor noch im selben Augenblick
  const save = (where: string, dish: NewDish, stay = false) => {
    plan(dish, where === IDEAS ? null : where)
    flushSync(() => go.type(stay || where === IDEAS ? where : nextFree(days, where, store.plan, now)))
  }
  const drop = (date: string) => {
    const what = placing!
    go.place(undefined)
    if (!what.ids) return plan({ title: what.title, ...(what.recipeId && { recipeId: what.recipeId }) }, date)
    const records = moveDishes(what.ids, date, store.plan)
    if (!records.length) return
    const seq = store.do(`${what.title} verschoben`, records)
    toast({ text: `${what.title} am ${longDay(date)}${records.length > what.ids.length ? ', getauscht' : ''}`, undo: () => store.undo(seq) })
  }
  const fill = () => {
    const seq = store.do('Leere Tage gefüllt', gaps.map((g) => ({ type: 'plan', id: g.ideaId ?? newId(), patch: { date: g.date, ...(!g.ideaId && { title: g.title, recipeId: g.recipeId, servings: s.servings, course: 'main' }) } })))
    toast({ text: gaps.length === 1 ? `${gaps[0]!.title} am ${longDay(gaps[0]!.date)}` : `${gaps.length} Tage gefüllt`, undo: () => store.undo(seq) })
  }
  const input = (where: string, label: string) => <DishInput key={where} label={label} onSave={(dish, stay) => save(where, dish, stay)} onLeave={(dish) => { if (dish) plan(dish, where === IDEAS ? null : where); go.type(undefined) }} onPaste={(text) => { go.type(undefined); go.paste(text) }} />

  const row = (date: string) => {
    const list = on(date), past = date < now, isToday = date === now
    const day = <span className={`grid w-12 shrink-0 content-center justify-items-center self-stretch rounded-l-[18px] py-1.5 leading-none tabular-nums ${isToday ? 'bg-plate text-white' : 'text-mute'}`}><span className="text-sm font-semibold">{SHORT[weekdayOf(date)]}</span><b className="pt-0.5 text-lg">{Number(date.slice(8))}</b></span>
    if (placing) return <button key={date} className="card flex min-h-14 w-full items-center gap-3 pr-4 outline-2 -outline-offset-2 outline-blue/50 outline-dashed" aria-label={`${placing.title} auf ${dayLabel(date)}`} onClick={() => drop(date)}>{day}<span className="min-w-0 flex-1 truncate text-mute">{list.map((e) => e.title).join(', ') || 'frei'}</span></button>
    if (!list.length && typing !== date) return <button key={date} className={`card flex min-h-14 w-full items-center gap-3 pr-4 ${past ? 'opacity-60' : ''}`} aria-label={`${dayLabel(date)}, frei. Gericht eintragen`} onClick={() => go.type(date)}>{day}{!past && <span className="flex items-center gap-1.5 text-mute"><Icon name="plus" size={18} className="text-blue" />{isToday ? 'Was gibt es heute?' : 'Gericht'}</span>}</button>
    return (
      <div key={date} className={`card flex min-h-14 gap-3 pr-2 ${past ? 'opacity-60' : ''}`}>
        <button className="flex self-stretch" aria-label={`${dayLabel(date)}, Gericht dazu`} onClick={() => go.type(date)}>{day}</button>
        <div className="grid min-w-0 flex-1 content-center py-1">{list.map((e) => <Dish key={e.id} entry={e} today={isToday} go={go} />)}{typing === date && input(date, dayLabel(date))}</div>
      </div>
    )
  }

  return (
    <main className={`px-3 ${typing ? 'pb-[60dvh]' : 'pb-48'}`}>{/* beim Tippen Platz lassen, damit die Zeile über der Tastatur steht */}
      <div className="flex items-center justify-between pb-1">
        <IconButton name="caret-left" label="Frühere Tage" size={22} onClick={() => setPage(page - 1)} />
        <button className="min-h-11 px-3 text-center font-semibold tabular-nums" aria-label="Zu dieser Woche" onClick={() => setPage(0)}>{shortDate(days[0]!)} – {shortDate(days[6]!)}</button>
        <IconButton name="caret-right" label="Spätere Tage" size={22} onClick={() => setPage(page + 1)} />
      </div>
      <div className="grid gap-1.5">{days.map(row)}</div>
      {hint && !placing && !typing && store.plan.length > 0 && <div className="card mt-3 flex items-center gap-1 pl-4"><button className="min-h-12 flex-1 py-2 leading-tight" onClick={() => { seen(); go.open('phone') }}>Küchenzettel als App ablegen: <b className="text-blue">so geht’s</b></button><IconButton name="x" label="Hinweis schließen" size={18} className="text-mute" onClick={seen} /></div>}
      {!placing && <section className="card mt-3 px-4 pt-1 pb-3" aria-label="Ideen">
        <div className="flex items-center gap-2"><Icon name="bulb" size={22} className="text-warn" /><h2 className="m-0 flex-1 text-lg font-bold">Ideen</h2><button className="link" onClick={() => go.open('ideas')}>Bearbeiten</button></div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {ideas.map((e) => <button key={e.id} className="chip" onClick={() => go.dish({ entry: e.id })}>{e.title}</button>)}
          {typing !== IDEAS && <button className="chip gap-1.5 !bg-transparent !px-2 text-blue" onClick={() => go.type(IDEAS)}><Icon name="plus" size={20} />Idee</button>}
        </div>
        {typing === IDEAS && input(IDEAS, 'Idee')}
        {fresh.length > 0 && typing === undefined && <><p className="m-0 pt-3 pb-2 text-mute">Wie wäre es mit …</p><div className="flex flex-wrap gap-2">{fresh.map((i) => <button key={i.title} className="chip chip-new gap-1.5" aria-label={`${i.title} als Idee merken`} onClick={() => plan({ title: i.title, ...(i.recipeId && { recipeId: i.recipeId }) }, null)}><Icon name="plus" size={18} />{i.title}</button>)}</div></>}
        {gaps.length > 0 && typing === undefined && <button className="btn mt-4 w-full" onClick={fill}>Leere Tage füllen</button>}
      </section>}

      {placing ? <div className="fix bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 px-3"><div className="flex min-h-12 items-center gap-2 rounded-2xl bg-[#14241b] pr-1 pl-4 text-white shadow-lg dark-line"><span className="clamp min-w-0 flex-1 leading-tight">Tag antippen für <b>{placing.title}</b></span><button className="min-h-11 px-3 font-bold text-[#7fd6a6]" onClick={() => go.place(undefined)}>Abbrechen</button></div></div>
        : count > 0 && typing === undefined && <div className="fix pointer-events-none bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 flex justify-end px-3"><button className="btn btn-go pointer-events-auto !min-h-11 !rounded-full shadow-lg" onClick={() => go.check({ days: daysUntil(now, days[6]!) + 1 })}><Icon name="shopping-cart-simple" size={20} />{count} an Bring!</button></div>}
    </main>
  )
}

function Dish({ entry: e, today: isToday, go }: { entry: PlanEntry; today: boolean; go: Go }) {
  const store = useStore(), toast = useToast(), r = e.recipeId ? store.recipeMap.get(e.recipeId) : undefined, course = e.course && e.course !== 'main', waits = r?.url && loading.has(r.id) && e.title === linkTitle(r.url)
  const away = () => { const seq = store.do(`${e.title} entfernt`, [{ type: 'plan', id: e.id, patch: null }]); toast({ text: `${e.title} entfernt`, undo: () => store.undo(seq) }) }
  return (
    <Swipe onAway={away}>
      <div className="flex items-center gap-1.5">
        <button className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1 leading-tight ${isToday ? 'font-bold' : 'font-medium'} ${e.cooked ? 'text-mute' : ''}`} onClick={() => go.dish({ entry: e.id })}>
          {r?.imageUrl && <Thumb title={e.title} src={r.imageUrl} size={42} />}
          <span className="min-w-0">{course && <span className="block text-sm font-normal text-mute">{courseName(e.course)}</span>}{waits ? <span className="wait text-mute">Name wird geladen …</span> : e.title}{e.cooked && <><Icon name="check" size={18} className="ml-1.5 inline text-blue" /><span className="sr-only">gekocht</span></>}</span>
        </button>
        {e.cook && <Avatar who={store.member(e.cook)} size={30} />}
        {r?.url && <LinkOut url={r.url} title={e.title} />}
      </div>
    </Swipe>
  )
}

// Zeile zum Tippen mit höchstens fünf Vorschlägen. Name oder Link
function DishInput({ label, onSave, onLeave, onPaste }: { label: string; onSave: (dish: NewDish, stay?: boolean) => void; onLeave: (dish?: NewDish) => void; onPaste: (text: string) => void }) {
  const store = useStore(), [text, setText] = useState(''), ref = useRef<HTMLInputElement>(null), box = useRef<HTMLFormElement>(null), done = useRef(false)
  useLayoutEffect(() => { ref.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'start' }) }, [])
  const dish = readDish(text), soon = text ? [] : store.plan.filter((e) => e.date && e.date >= today()).map((e) => e.title) // ohne Eingabe nichts vorschlagen, was schon ansteht
  const found = suggest(dish?.url ? '\n' : text, store.recipes, store.plan, 20).filter((s) => !soon.includes(s.title)).slice(0, 5)
  const save = (d: NewDish | undefined, stay = false) => { if (!d) return leave(); done.current = !stay; setText(''); onSave(d, stay) }
  const leave = (d?: NewDish) => { if (done.current) return; done.current = true; onLeave(d) }
  const pick = (s: Suggested) => save({ title: s.title, ...(s.recipeId && { recipeId: s.recipeId }) })
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault() // sonst verliert das Feld den Cursor und die Tastatur geht zu
  return (
    <form ref={box} className="scroll-mt-42" onSubmit={(e) => { e.preventDefault(); save(dish) }}>
      <div className="flex min-h-14 items-center">
        <input ref={ref} className="min-h-11 min-w-0 flex-1 border-0 border-b-2 border-solid border-blue bg-transparent p-0 outline-none placeholder:text-mute" aria-label={`Gericht, ${label}`} placeholder="Name oder Link" autoComplete="off" enterKeyHint="next" value={text}
          onChange={(e) => setText(e.target.value)} onBlur={() => leave(dish)} onKeyDown={(e) => { if (e.key === 'Escape') { setText(''); leave() } }}
          onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (/\n/.test(t)) { e.preventDefault(); done.current = true; onPaste(t) } }} />
        {dish && <button type="button" className="icon icon-soft ml-2 text-blue" aria-label="Eintragen und noch eins an diesem Tag" title="Noch eins an diesem Tag" onMouseDown={keep} onClick={() => save(dish, true)}><Icon name="plus" size={22} /></button>}
      </div>
      {found.length > 0 && <ul className="m-0 list-none p-0 pb-1">{found.map((s) => <li key={s.title}><button type="button" className="min-h-12 w-full truncate text-mute" onMouseDown={keep} onClick={() => pick(s)}>{s.title}</button></li>)}</ul>}
    </form>
  )
}
