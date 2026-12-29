// Ein Gericht, ein Blatt: aus Woche, Ideen, Rezepten und Einkauf dasselbe. Öffnet sofort alles.
import { useState, type ReactNode } from 'react'
import { COURSES, courseName, type Course } from '../core/course.ts'
import { unsuitable, type Diet } from '../core/diet.ts'
import { exportRecipe } from '../core/export.ts'
import { isCookidoo, normalizeUrl, parseRecipe } from '../core/import.ts'
import { isWebLink } from '../core/model.ts'
import { nameKey } from '../core/names.ts'
import { consumption } from '../core/pantry.ts'
import { recipeRecord } from '../core/plan.ts'
import { seasonal } from '../core/season.ts'
import type { Recipe } from '../core/types.ts'
import { formatAmount, scaleAmount } from '../core/units.ts'
import { longDay, shortDate, thisMonth } from './dates.ts'
import type { Go } from './go.ts'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { Avatar, copy, Icon, IconButton, Sheet, Stepper, useToast } from './ui.tsx'

type Open = 'menu' | 'name' | 'link' | 'ingredients'
const SOURCE: Record<Recipe['source'], string> = { own: 'eigenes Rezept', cookidoo: 'aus Cookidoo', web: 'aus dem Netz', ai: 'von der KI' }

export function Dish({ of, go, onClose }: { of: { entry?: string; recipe?: string }; go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), send = useSend(), s = store.settings
  const e = store.plan.find((x) => x.id === of.entry), r = store.recipeMap.get(e?.recipeId ?? of.recipe ?? '')
  const [own, setOwn] = useState(r?.servings ?? s.servings), [open, setOpen] = useState<Open>()
  if (!e && !r) return null
  const title = e?.title ?? r!.title, servings = e ? e.servings ?? r?.servings ?? s.servings : own, factor = r?.servings ? servings / r.servings : 1
  const list = r?.ingredients ?? [], bare = !r?.url && !list.length && !r?.steps?.length
  const wrong = unsuitable(list.map((i) => i.name), s.diet as Diet), season = s.season && r ? seasonal(list, thisMonth()) : []
  const facts = [r?.minutes && `${r.minutes} Min.`, r?.difficulty, season.length > 0 && `hat Saison: ${season.slice(0, 2).join(', ')}`].filter(Boolean).join(' · ')
  const flip = (what: Open) => setOpen(open === what ? undefined : what)

  const setEntry = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'plan', id: e!.id, patch }])
  const setRecipe = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'recipe', id: r!.id, patch }])
  // Kommt zu einem bloßen Namen etwas dazu, entsteht daraus ein Rezept
  const extend = (label: string, more: Partial<Recipe>) => {
    const id = newId()
    const seq = r ? setRecipe(label, JSON.parse(JSON.stringify(more)) as Record<string, unknown>) : store.do(label, [recipeRecord({ title, source: 'own', ingredients: [], ...(e?.course && { course: e.course }), ...more }, id, store.backend.me.id), { type: 'plan', id: e!.id, patch: { recipeId: id, servings } }])
    setOpen(undefined); toast({ text: label, undo: () => store.undo(seq) })
  }
  const cooked = () => {
    if (e!.cooked) return void setEntry(`${title} doch nicht gekocht`, { cooked: null })
    const use = r && s.pantry ? consumption(r, factor, store.pantry, store.catalog) : []
    const seq = store.do(`${title} gekocht`, [{ type: 'plan', id: e!.id, patch: { cooked: true } }, ...(r ? [{ type: 'recipe', id: r.id, patch: { lastCooked: today() } }] : []), ...use.map((u) => ({ type: 'pantry', id: u.id, patch: u.patch as Record<string, unknown> }))])
    toast({ text: use.length ? `Gekocht. Vorrat angepasst: ${use.map((u) => u.name).join(', ')}` : 'Gekocht', undo: () => store.undo(seq) })
  }
  const shop = () => { onClose(); void send(needsForItems(list.map((i) => ({ ...i, ...(i.amount && { amount: scaleAmount(i.amount, factor) }) })), `import:${newId()}`, title).map((n) => ({ ...n, checked: !s.staples.some((x) => nameKey(x) === nameKey(n.name)) }))) }
  const remove = () => {
    const seq = e ? store.do(`${title} entfernt`, [{ type: 'plan', id: e.id, patch: null }]) : store.do(`${title} gelöscht`, [{ type: 'recipe', id: r!.id, patch: null }])
    onClose(); toast({ text: e ? `${title} entfernt` : `${title} gelöscht`, undo: () => store.undo(seq) })
  }
  const say = (text: string) => { setOpen(undefined); toast({ text }) }
  const item = (label: string, onClick: () => void, bad = false) => <button className={`row !min-h-12 ${bad ? 'text-bad' : ''}`} onClick={onClick}>{label}</button>

  const menu = open === 'menu' && <div className="pb-2">
    {e && list.length > 0 && item(e.shop === false ? 'Wieder einkaufen' : 'Nicht einkaufen', () => { setEntry(e.shop === false ? 'Wird eingekauft' : 'Wird nicht eingekauft', { shop: e.shop === false ? null : false }); say(e.shop === false ? 'Zutaten zählen wieder mit' : 'Zutaten werden nicht eingekauft') })}
    {e?.date && item(`Noch ein Gericht am ${longDay(e.date)}`, () => { const { date } = e; onClose(); go.tab('week'); go.type(date!) })}
    {item('Name und Gang ändern', () => setOpen('name'))}
    {r && item('Duplizieren', () => { const seq = store.do(`${r.title} dupliziert`, [recipeRecord({ ...r, title: `${r.title} (Kopie)`, source: 'own' }, newId(), store.backend.me.id)]); setOpen(undefined); toast({ text: 'Kopie liegt bei den Rezepten', undo: () => store.undo(seq) }) })}
    {r && item('Als Text kopieren', async () => say((await copy(exportRecipe(r))) ? 'Kopiert' : 'Kopieren hat nicht geklappt'))}
    {r && item(r.blocked ? 'Wieder vorschlagen' : 'Nicht mehr vorschlagen', () => { setRecipe('Vorschlag geändert', { blocked: r.blocked ? null : true }); say(r.blocked ? 'Wird wieder vorgeschlagen' : 'Wird nicht mehr vorgeschlagen') })}
    {item(e ? 'Entfernen' : 'Rezept löschen', remove, true)}
  </div>
  const more = <IconButton name="dots-three" label="Mehr" pressed={open === 'menu'} className="-mr-2.5" onClick={() => flip('menu')} />
  const cook = e?.date && store.members.length > 1 && <span className="flex items-center text-sm text-mute" role="group" aria-label="Wer kocht?">Kocht:<span className="-mr-1.5 -ml-1 flex -space-x-1.5">{store.members.map((m) => <button key={m.id} className="grid size-11 place-items-center" aria-label={`${m.name} kocht`} aria-pressed={e.cook === m.id} onClick={() => setEntry('Koch gewählt', { cook: e.cook === m.id ? null : m.id })}><span className={`rounded-full p-0.5 ${e.cook === m.id ? 'bg-plate' : 'opacity-45'}`}><Avatar who={m} size={26} /></span></button>)}</span></span>
  const wide = store.members.length > 2 // Ab drei Personen passt „Kocht“ nicht mehr in dieselbe Zeile
  const footer = <>{menu}{wide && cook}{e?.date ? (
    <div className="flex items-center justify-between gap-x-1">
      <button className="link" onClick={() => go.place({ title, ids: [e.id] })}>Verschieben</button>
      {!wide && cook}
      <button className="link gap-1" aria-pressed={Boolean(e.cooked)} onClick={cooked}>{e.cooked && <Icon name="check" size={18} />}Gekocht</button>{more}
    </div>
  ) : (
    <div className="flex items-center gap-2">
      <button className={`btn flex-1 ${list.length && !e ? '' : 'btn-go'}`} onClick={() => go.place({ title, ...(e ? { ids: [e.id] } : { recipeId: r!.id, servings: own }) })}>Einplanen</button>
      {!e && list.length > 0 && <button className="btn btn-go flex-1" onClick={shop}>An Bring!</button>}{more}
    </div>
  )}</>

  return (
    <Sheet tall label={title} onClose={onClose} footer={footer}
      title={<span className="flex items-center gap-3">{r?.imageUrl && <img src={r.imageUrl} alt="" width={56} height={56} referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-xl object-cover" />}<span className="min-w-0 text-balance">{title}</span></span>}
      actions={r && <IconButton name="heart" label="Favorit" fill={Boolean(r.favorite)} pressed={Boolean(r.favorite)} className={r.favorite ? 'text-blue' : 'text-mute'} onClick={() => setRecipe(r.favorite ? 'Kein Favorit mehr' : 'Favorit', { favorite: r.favorite ? null : true })} />}>
      {(facts || (e?.course && e.course !== 'main')) && <p className="m-0 -mt-1 pb-3 text-[15px] text-mute">{[e?.course && e.course !== 'main' && courseName(e.course), facts].filter(Boolean).join(' · ')}</p>}
      {wrong.length > 0 && <p className="m-0 pb-3 font-semibold text-warn">Nicht {s.diet}: {wrong.join(', ')}</p>}
      {open === 'name' && <NameForm title={title} course={e?.course ?? r?.course} onSave={(name, course) => {
        const seq = store.do(`${name} geändert`, [...(e ? [{ type: 'plan', id: e.id, patch: { title: name, course } }] : []), ...(r ? [{ type: 'recipe', id: r.id, patch: { title: name, course } }] : [])])
        setOpen(undefined); toast({ text: 'Geändert', undo: () => store.undo(seq) })
      }} />}
      {r?.url && <a className="btn btn-go w-full" href={r.url} target="_blank" rel="noreferrer">{isCookidoo(r.url) ? 'In Cookidoo öffnen' : 'Rezept öffnen'}<Icon name="arrow-up-right" size={20} /></a>}

      {list.length > 0 && <>
        <div className="flex items-center justify-between pt-4"><h2 className="m-0 text-lg font-bold">Zutaten</h2><Stepper label="Portionen" value={servings} onChange={(n) => (e ? setEntry('Portionen geändert', { servings: n }) : setOwn(n))} /></div>
        {e?.shop === false && <p className="m-0 pb-1 text-[15px] text-mute">Werden nicht eingekauft</p>}
        <ul className="m-0 list-none p-0">{list.map((i, k) => <li key={k} className="grid grid-cols-[5.25rem_1fr] gap-3 py-1.5 leading-snug"><span className="text-mute tabular-nums">{i.amount ? formatAmount(scaleAmount(i.amount, factor)) : ''}</span><span>{i.name}{(i.note || i.prep) && <span className="text-[15px] text-mute">, {[i.note, i.prep].filter(Boolean).join(', ')}</span>}</span></li>)}</ul>
      </>}
      {r?.steps && r.steps.length > 0 && <><h2 className="m-0 pt-5 pb-1 text-lg font-bold">Zubereitung</h2><ol className="m-0 grid gap-2.5 pl-6">{r.steps.map((x, k) => <li key={k} className="list-decimal pl-1 leading-normal marker:text-mute">{x}</li>)}</ol></>}

      {open === 'link' && <LinkForm onSave={(url) => extend('Link hinzugefügt', { url, source: isCookidoo(url) ? 'cookidoo' : 'web' })} />}
      {open === 'ingredients' && <IngredientsForm onSave={(got) => extend('Zutaten hinzugefügt', got)} title={title} servings={servings} />}
      {!list.length && open !== 'link' && open !== 'ingredients' && <div className="grid justify-items-start pt-1">{bare && <button className="link" onClick={() => setOpen('link')}>Link hinzufügen</button>}<button className="link" onClick={() => setOpen('ingredients')}>Zutaten hinzufügen</button></div>}

      {!bare && <div className="mt-5 border-t border-line pt-1">
        {e && r?.notes && <p className="m-0 pt-3 whitespace-pre-wrap">{r.notes}</p>}
        <Note key={e?.id ?? r!.id} value={(e ? e.note : r!.notes) ?? ''} label={e ? 'Notiz für diesen Tag' : 'Notiz'} onSave={(text) => (e ? setEntry('Notiz geändert', { note: text || null }) : setRecipe('Notiz geändert', { notes: text || null }))} />
        {r && <><div className="flex items-center justify-between border-t border-line"><span>Bewertung</span><span className="-mr-2.5 flex" role="group" aria-label="Bewertung">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`grid size-11 place-items-center ${n <= (r.rating ?? 0) ? 'text-blue' : 'text-line'}`} aria-label={`${n} von 5`} aria-pressed={n === r.rating} onClick={() => setRecipe('Bewertung geändert', { rating: n === r.rating ? null : n })}><Icon name="star" size={22} fill /></button>)}</span></div>
          <p className="m-0 border-t border-line pt-3 text-sm text-mute">{[SOURCE[r.source], r.lastCooked && `zuletzt gekocht am ${shortDate(r.lastCooked)}`].filter(Boolean).join(' · ')}</p></>}
      </div>}
    </Sheet>
  )
}

const Form = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => <form className="grid gap-2 pt-2 pb-3" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>{children}<button className="btn btn-go">Fertig</button></form>

function NameForm({ title, course, onSave }: { title: string; course: Course | undefined; onSave: (title: string, course: Course) => void }) {
  const [name, setName] = useState(title), [which, setWhich] = useState<Course>(course ?? 'main')
  return <Form onSubmit={() => { if (name.trim()) onSave(name.trim(), which) }}><input className="field" aria-label="Name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /><select className="field" aria-label="Gang" value={which} onChange={(e) => setWhich(e.target.value as Course)}>{COURSES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Form>
}
function LinkForm({ onSave }: { onSave: (url: string) => void }) {
  const [text, setText] = useState(''), [bad, setBad] = useState(false)
  const save = () => { const url = normalizeUrl(/https?:\/\/\S+/.exec(text)?.[0] ?? (/^[\w-]+(\.[\w-]+)+\//.test(text.trim()) ? `https://${text.trim()}` : '')); if (isWebLink(url)) onSave(url); else setBad(true) }
  return <Form onSubmit={save}><input className="field" inputMode="url" autoFocus aria-label="Link" placeholder="Link einfügen" value={text} onChange={(e) => { setText(e.target.value); setBad(false) }} />{bad && <p className="m-0 text-[15px] text-bad" role="alert">Das ist kein Link. Er beginnt mit https://</p>}</Form>
}
// Ein Feld für alles: Zutaten je Zeile, dahinter darf die Zubereitung stehen
function IngredientsForm({ title, servings, onSave }: { title: string; servings: number; onSave: (got: Partial<Recipe>) => void }) {
  const [text, setText] = useState(''), got = parseRecipe(`Rezept: ${title}\nPortionen: ${servings}\nZutaten:\n${text}`)
  return <Form onSubmit={() => { if (got?.ingredients.length) onSave({ ingredients: recipeRecord(got, 'x', 'x').patch!.ingredients as Recipe['ingredients'], servings: got.servings ?? servings, ...(got.steps && { steps: got.steps }) }) }}><textarea className="field" rows={6} autoFocus aria-label="Zutaten" placeholder={'250 g Linsen\n1 Dose Kokosmilch'} value={text} onChange={(e) => setText(e.target.value)} />{text.trim() && <p className="m-0 text-[15px] text-mute">{got?.ingredients.length ?? 0} {got?.ingredients.length === 1 ? 'Zutat' : 'Zutaten'} für {servings} Portionen erkannt</p>}</Form>
}
function Note({ value, label, onSave }: { value: string; label: string; onSave: (text: string) => void }) {
  return <textarea className="field-sizing-content block min-h-12 w-full resize-none border-0 bg-transparent p-0 py-3 outline-none placeholder:text-mute" aria-label={label} placeholder={`${label} …`} defaultValue={value} onBlur={(e) => { const t = e.target.value.trim(); if (t !== value) onSave(t) }} />
}
