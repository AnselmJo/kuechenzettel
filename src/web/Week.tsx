// Die Woche als Liste. In der Zeile tippen, Eingabetaste springt zum nächsten freien Tag.
import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { courseName, order } from '../core/course.ts'
import { readDish, suggest, type Suggested } from '../core/dishes.ts'
import { moveDishes, nextFree, planDish, weekDays, type NewDish } from '../core/plan.ts'
import { fillEmptyDays } from '../core/suggest.ts'
import type { PlanEntry } from '../core/types.ts'
import { dayLabel, daysUntil, longDay, shortDate, shortDay } from './dates.ts'
import { IDEAS, type Go } from './go.ts'
import { needsForRange, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { Avatar, Icon, IconButton, LinkOut, useToast } from './ui.tsx'

export function Week({ go }: { go: Go }) {
  const store = useStore(), toast = useToast(), send = useSend(), now = today()
  const [page, setPage] = useState(0), [busy, setBusy] = useState(false)
  const days = weekDays(now, page, store.settings.weekStart), { placing, typing } = go
  const on = (date: string) => store.plan.filter((e) => e.date === date).sort((a, b) => order(a.course) - order(b.course))
  const ideas = store.plan.filter((e) => !e.date), gaps = fillEmptyDays(days.filter((d) => d >= now), store.plan, store.recipes.filter((r) => (r.course ?? 'main') === 'main'))
  // Gesendet wird, was man sieht: die gezeigte Woche ab heute
  const { needs, removed } = needsForRange(days[0]! > now ? days[0]! : now, days[6]!), count = days[6]! < now ? 0 : needs.filter((n) => n.checked).length

  const plan = (dish: NewDish, date: string | null) => {
    const { title, records } = planDish(dish, date, date ? on(date).map((e) => e.course) : [], { recipes: store.recipes, servings: store.settings.servings, by: store.backend.me.id, newId })
    const seq = store.do(date ? `${title} geplant` : `${title} gemerkt`, records)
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
    const seq = store.do('Leere Tage gefüllt', gaps.map((s) => ({ type: 'plan', id: s.ideaId ?? newId(), patch: { date: s.date, ...(!s.ideaId && { title: s.title, recipeId: s.recipeId, servings: store.settings.servings, course: 'main' }) } })))
    toast({ text: gaps.length === 1 ? `${gaps[0]!.title} am ${longDay(gaps[0]!.date)}` : `${gaps.length} Tage gefüllt`, undo: () => store.undo(seq) })
  }
  const input = (where: string, label: string) => <DishInput key={where} label={label} onSave={(dish, stay) => save(where, dish, stay)} onLeave={(dish) => { if (dish) plan(dish, where === IDEAS ? null : where); go.type(undefined) }} onPaste={(text) => { go.type(undefined); go.paste(text) }} />

  const row = (date: string) => {
    const list = on(date), past = date < now
    const day = <span className={`w-19 shrink-0 pl-4 whitespace-nowrap tabular-nums ${date === now ? 'font-extrabold text-blue' : 'text-mute'}`}>{shortDay(date)}</span>
    if (placing) return <button key={date} className="flex min-h-13 w-full items-center border-t border-line bg-soft pr-4" aria-label={`${placing.title} auf ${dayLabel(date)}`} onClick={() => drop(date)}>{day}<span className="min-w-0 flex-1 truncate text-mute">{list.map((e) => e.title).join(', ')}</span></button>
    if (!list.length && typing !== date) return <button key={date} className="flex min-h-13 w-full items-center border-t border-line" aria-label={`${dayLabel(date)}, frei`} onClick={() => go.type(date)}>{day}</button>
    return (
      <div key={date} className={`flex border-t border-line pr-4 ${list.length > 1 ? 'py-1' : ''} ${past ? 'text-mute' : ''}`}>
        <button className={`flex items-center self-start ${list.length > 1 ? 'min-h-11' : 'min-h-13'}`} aria-label={`${dayLabel(date)}, Gericht dazu`} onClick={() => go.type(date)}>{day}</button>
        <div className="min-w-0 flex-1">{list.map((e) => <Dish key={e.id} entry={e} today={date === now} go={go} tight={list.length > 1} />)}{typing === date && input(date, dayLabel(date))}</div>
      </div>
    )
  }

  return (
    <main className={typing ? 'pb-[60dvh]' : 'pb-44'}>{/* beim Tippen Platz lassen, damit die Zeile über der Tastatur steht */}
      <div className="flex items-center justify-between px-2 pb-1">
        <IconButton name="caret-left" label="Frühere Tage" size={20} onClick={() => setPage(page - 1)} />
        <button className="min-h-11 px-3 text-center tabular-nums" aria-label="Zu dieser Woche" onClick={() => setPage(0)}>{shortDate(days[0]!)} – {shortDate(days[6]!)}</button>
        <IconButton name="caret-right" label="Spätere Tage" size={20} onClick={() => setPage(page + 1)} />
      </div>
      {days.map(row)}
      {!placing && <section className="border-t border-line px-4 pt-3" aria-label="Ideen">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 mr-1 text-base font-normal text-mute">Ideen</h2>
          {ideas.map((e) => <button key={e.id} className="chip" onClick={() => go.dish({ entry: e.id })}>{e.title}</button>)}
          {typing !== IDEAS && <IconButton name="plus" label="Idee merken" size={20} className="text-blue" onClick={() => go.type(IDEAS)} />}
        </div>
        {typing === IDEAS && input(IDEAS, 'Idee')}
        {gaps.length > 0 && typing === undefined && <button className="link" onClick={fill}>Leere Tage füllen</button>}
      </section>}

      {placing ? <div className="fix bottom-[84px] z-20 px-4"><div className="flex min-h-14 items-center gap-2 rounded-2xl bg-[#14241b] pr-1 pl-4 text-white shadow-lg dark-line"><span className="clamp min-w-0 flex-1 leading-tight">Tag antippen für <b>{placing.title}</b></span><button className="min-h-11 px-3 font-bold text-[#7fd6a6]" onClick={() => go.place(undefined)}>Abbrechen</button></div></div>
        : count > 0 && typing === undefined && <div className="fix bottom-[calc(80px+env(safe-area-inset-bottom))] z-10 px-4"><button className="btn btn-go w-full shadow-lg" disabled={busy} onClick={async () => { if (!store.settings.quickSend) return go.tab('shopping', daysUntil(now, days[6]!) + 1); setBusy(true); await send(needs, removed); setBusy(false) }}>{busy ? 'Wird gesendet …' : `${count} ${count === 1 ? 'Zutat' : 'Zutaten'} an Bring!`}</button></div>}
    </main>
  )
}

function Dish({ entry: e, today: isToday, tight, go }: { entry: PlanEntry; today: boolean; tight: boolean; go: Go }) {
  const store = useStore(), url = e.recipeId ? store.recipeMap.get(e.recipeId)?.url : undefined, course = e.course && e.course !== 'main'
  return (
    <div className="flex items-center gap-1">
      <button className={`flex ${tight ? 'min-h-11' : 'min-h-13'} min-w-0 flex-1 items-center py-1.5 leading-tight ${isToday ? 'font-bold' : ''} ${e.cooked ? 'text-mute' : ''}`} onClick={() => go.dish({ entry: e.id })}>
        <span>{course && <span className="mr-1.5 text-sm font-normal text-mute">{courseName(e.course)}</span>}{e.title}{e.cooked && <Icon name="check" size={16} className="ml-1.5 inline text-blue" />}{e.cooked && <span className="sr-only">gekocht</span>}</span>
      </button>
      {e.cook && <Avatar who={store.member(e.cook)} size={26} />}
      {url && <LinkOut url={url} title={e.title} />}
    </div>
  )
}

// Zeile zum Tippen mit höchstens fünf Vorschlägen. Name oder Link
function DishInput({ label, onSave, onLeave, onPaste }: { label: string; onSave: (dish: NewDish, stay?: boolean) => void; onLeave: (dish?: NewDish) => void; onPaste: (text: string) => void }) {
  const store = useStore(), [text, setText] = useState(''), ref = useRef<HTMLInputElement>(null), box = useRef<HTMLFormElement>(null), done = useRef(false)
  useLayoutEffect(() => { ref.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'start' }) }, [])
  const dish = readDish(text), found = suggest(dish?.url ? '\n' : text, store.recipes, store.plan, 5)
  const save = (d: NewDish | undefined, stay = false) => { if (!d) return leave(); done.current = !stay; setText(''); onSave(d, stay) }
  const leave = (d?: NewDish) => { if (done.current) return; done.current = true; onLeave(d) }
  const pick = (s: Suggested) => save({ title: s.title, ...(s.recipeId && { recipeId: s.recipeId }) })
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault() // sonst verliert das Feld den Cursor und die Tastatur geht zu
  return (
    <form ref={box} className="scroll-mt-42" onSubmit={(e) => { e.preventDefault(); save(dish) }}>
      <div className="flex min-h-13 items-center">
        <input ref={ref} className="min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 outline-none placeholder:text-mute" aria-label={`Gericht, ${label}`} placeholder="Name oder Link" autoComplete="off" enterKeyHint="next" value={text}
          onChange={(e) => setText(e.target.value)} onBlur={() => leave(dish)} onKeyDown={(e) => { if (e.key === 'Escape') { setText(''); leave() } }}
          onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (/\n/.test(t)) { e.preventDefault(); done.current = true; onPaste(t) } }} />
        {dish && <button type="button" className="icon -mr-2.5 text-blue" aria-label="Eintragen und noch eins an diesem Tag" title="Noch eins an diesem Tag" onMouseDown={keep} onClick={() => save(dish, true)}><Icon name="plus" size={20} /></button>}
      </div>
      {found.length > 0 && <ul className="m-0 list-none border-l-2 border-line p-0 pb-1">{found.map((s) => <li key={s.title}><button type="button" className="min-h-11 w-full truncate pl-3 text-mute" onMouseDown={keep} onClick={() => pick(s)}>{s.title}</button></li>)}</ul>}
    </form>
  )
}
