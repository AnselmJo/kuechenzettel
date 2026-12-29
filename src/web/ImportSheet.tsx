import { useMemo, useState } from 'react'
import { prompts } from '../core/ai.ts'
import type { Diet } from '../core/diet.ts'
import { exportPantry } from '../core/export.ts'
import { addDays, isCookidoo, parseImport, parseLine, toIngredient, type ImportResult } from '../core/import.ts'
import type { ParsedItem, Recipe } from '../core/types.ts'
import { formatAmount } from '../core/units.ts'
import type { Go, Tab } from './alt.tsx'
import { LinkOut } from './ui.tsx'
import { EXAMPLES } from './demo.ts'
import { Pic, Plate, tint } from './food.tsx'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { copy, Icon, IconButton, Sheet, useToast } from './alt.tsx'
import { dayLabel } from './dates.ts'

const KIND: Record<ImportResult['kind'], [SymbolName, string]> = { empty: ['clipboard-text', ''], links: ['link', 'Rezept-Link'], list: ['basket', 'Einkaufsliste'], dishes: ['lightbulb', 'Gerichte'], recipes: ['cooking-pot', 'Rezept'], week: ['calendar-blank', 'Wochenplan'] }

export function ImportSheet({ initial = '', from, onClose, go }: { initial?: string; from?: Tab; onClose: () => void; go: Go }) {
  const store = useStore(), toast = useToast(), send = useSend()
  const [text, setText] = useState(initial), [skip, setSkip] = useState<Set<string>>(new Set()), [fixes, setFixes] = useState<Record<string, string>>({}), [fixing, setFixing] = useState<string>(), [busy, setBusy] = useState(false), [weeks, setWeeks] = useState(0)
  const result = useMemo(() => parseImport(text, { today: today(), ...(from && { from }) }), [text])
  const fill = (t: string) => { setText(t); setSkip(new Set()); setFixes({}); setWeeks(0) }
  const items = (list: ParsedItem[], at: number) => list.map((i, k) => { const key = `${at}-${k}`; return { key, item: fixes[key] !== undefined ? parseLine(fixes[key]) ?? i : i } })
  const lists = result.kind === 'list' ? result.lists.map((l, at) => ({ target: l.target, items: items(l.items, at) })) : []
  const total = lists.flatMap((l) => l.items).filter((i) => !skip.has(i.key)).length, fix = lists.flatMap((l) => l.items).find((i) => i.key === fixing)
  const saveRecipe = (r: Recipe, id = newId()) => ({ type: 'recipe', id, patch: { ...r, id: null, by: store.backend.me.id } as Record<string, unknown> })
  const done = (label: string, records: Parameters<typeof store.do>[1], icon: SymbolName, tab: 'week' | 'recipes') => { const seq = store.do(label, records); toast({ icon, text: label, undo: () => store.undo(seq) }); onClose(); go.tab(tab) }

  const act = async () => {
    setBusy(true)
    if (result.kind === 'list') {
      const known = await store.backend.lists()
      let ok = true
      for (const l of lists) {
        const use = l.items.filter((i) => !skip.has(i.key)).map((i) => toIngredient(i.item)), target = known.find((k) => k.name.toLowerCase() === l.target?.toLowerCase())
        if (use.length) ok = (await send(needsForItems(use), [], target?.listUuid)) && ok
      }
      if (ok) onClose()
    } else if (result.kind === 'recipes') done(result.recipes.length === 1 ? result.recipes[0]!.title : `${result.recipes.length} Rezepte`, result.recipes.map((r) => saveRecipe(r)), 'cooking-pot', 'recipes')
    else if (result.kind === 'week') {
      const records = result.days.flatMap((d) => {
        const known = store.recipes.find((r) => (d.url && r.url === d.url) || r.title.toLowerCase() === d.title.toLowerCase()), id = known?.id ?? (d.recipe || d.url ? newId() : undefined)
        const recipe: Recipe | undefined = known ? undefined : d.recipe ?? (d.url ? { title: d.title, source: isCookidoo(d.url) ? 'cookidoo' : 'web', url: d.url, ingredients: [] } : undefined)
        return [...(recipe && id ? [saveRecipe(recipe, id)] : []), { type: 'plan', id: newId(), patch: { title: d.title, date: addDays(d.date, weeks * 7), ...(d.course && { course: d.course }), ...(id && { recipeId: id, servings: store.settings.servings }), by: store.backend.me.id } }]
      })
      done(`${result.days.length} Gerichte geplant`, [...records, ...(result.extra ?? []).map((r) => saveRecipe(r))], 'calendar-blank', 'week')
    } else if (result.kind === 'dishes') {
      const records = result.dishes.flatMap((d) => {
        const known = store.recipes.find((r) => (d.url && r.url === d.url) || r.title.toLowerCase() === d.title.toLowerCase()), id = known?.id ?? (d.url ? newId() : undefined)
        const title = known?.title ?? (d.title || 'Rezept')
        return [...(!known && id && d.url ? [saveRecipe({ title, source: isCookidoo(d.url) ? 'cookidoo' : 'web', url: d.url, ingredients: [] }, id)] : []), { type: 'plan', id: newId(), patch: { title, ...(d.course && { course: d.course }), ...(id && { recipeId: id }), by: store.backend.me.id } }]
      })
      done(result.dishes.length === 1 ? result.dishes[0]!.title : `${result.dishes.length} Gerichte gemerkt`, records, 'lightbulb', 'week')
    } else if (result.kind === 'links') {
      const found: Recipe[] = []
      for (const url of result.links) {
        const known = store.recipes.find((r) => r.url === url)
        if (known) { onClose(); return go.recipe(known.id) }
        try { found.push(await store.backend.readRecipe(url)) } catch { found.push({ title: result.title || (isCookidoo(url) ? 'Cookidoo-Rezept' : new URL(url).hostname), source: isCookidoo(url) ? 'cookidoo' : 'web', url, ingredients: [] }) }
      }
      done(found.length === 1 ? found[0]!.title : `${found.length} Rezepte`, found.map((r) => saveRecipe(r)), 'link', 'recipes')
    }
    setBusy(false)
  }
  const [icon, kind] = KIND[result.kind]
  const ask: [SymbolName, string, string][] = [['basket', 'Einkaufsliste', prompts.list], ['cooking-pot', 'Rezept', prompts.recipe], ['calendar-blank', 'Wochenplan', prompts.week('', 7, store.settings.servings, store.settings.diet as Diet)], ['package', 'Aus Vorräten', prompts.pantry(exportPantry(store.pantry.filter((p) => p.state !== 'out')), store.settings.servings, store.settings.diet as Diet)]]

  return (
    <Sheet label="Einfügen" title={<span className="flex items-center gap-2"><Icon name={icon} size={28} fill={Boolean(kind)} className={kind ? 'text-blue' : ''} />{kind}</span>} onClose={onClose}
      footer={kind && <button className={`btn w-full !min-h-14 text-lg ${result.kind === 'list' ? 'btn-go' : 'btn-blue'}`} disabled={busy || (result.kind === 'list' && !total)} onClick={act}><Icon name={busy ? 'arrows-clockwise' : result.kind === 'list' ? 'basket' : 'check'} fill className={busy ? 'turn' : ''} />{result.kind === 'list' ? <>{total}<Icon name="caret-right" size={16} />Bring!</> : 'Übernehmen'}</button>}>
      <textarea id="einfuegen" aria-label="Text oder Link einfügen" className="field !rounded-[20px] !p-4" rows={text ? 3 : 5} placeholder="Liste, Rezept, Woche oder Link einfügen" value={text} onChange={(e) => fill(e.target.value)} />
      {!text && <>
        <p className="mt-6 mb-2.5 flex items-center gap-2 font-bold"><Icon name="sparkle" size={22} fill className="text-blue" />Frage für deine KI kopieren</p>
        <div className="grid grid-cols-4 gap-2">{ask.map(([i, label, p]) => <button key={label} className="flex min-h-22 flex-col items-center justify-center gap-1.5 rounded-[18px] bg-soft px-1 text-center text-xs leading-tight font-semibold hyphens-auto" onClick={async () => toast({ icon: 'copy', text: (await copy(p)) ? 'Kopiert, jetzt in deine KI einfügen' : 'Kopieren blockiert' })}><Icon name={i} size={28} />{label}</button>)}</div>
        <p className="mt-6 mb-2 text-sm text-mute">Im Entwurf ausprobieren</p>
        <div className="flex gap-2">{Object.entries(EXAMPLES).map(([name, t]) => <button key={name} className="btn flex-1 !px-2 text-sm" onClick={() => fill(t)}>{name}</button>)}</div>
      </>}
      {lists.map((l, at) => <div key={at} className="pt-3">{l.target && <h3 className="mt-1 mb-2 flex items-center gap-1.5 text-base font-bold"><Icon name="storefront" size={20} />{l.target}</h3>}<div className="tiles">{l.items.map(({ key, item }) => { const on = !skip.has(key), ask = Boolean(item.check); return (
        <div key={key} className="relative">
          <button className={`tile ${on ? '' : 'off'} ${ask ? 'ring-2 ring-warn' : ''}`} onClick={() => setFixing(key)}><Pic name={item.name || '?'} size={46} /><span className="name clamp">{item.name}</span><span className="amount clamp">{[item.amount && formatAmount(item.amount), item.note].filter(Boolean).join(', ')}</span></button>
          <button className="absolute -top-0.5 -right-0.5 grid size-11 place-items-center" aria-label={`${item.name} ${on ? 'weglassen' : 'dazunehmen'}`} aria-pressed={on} onClick={() => setSkip((s) => { const n = new Set(s); if (!n.delete(key)) n.add(key); return n })}><span className={`grid size-6 place-items-center rounded-full text-sm font-bold ${ask && on ? 'bg-warn text-bg' : on ? 'bg-plate text-white' : 'border-2 border-line bg-bg text-mute'}`}>{ask && on ? '?' : <Icon name={on ? 'check' : 'plus'} size={14} />}</span></button>
        </div>) })}</div></div>)}
      {result.kind === 'recipes' && result.recipes.map((r) => <div key={r.title} className="mt-3 rounded-[22px] p-4" style={{ background: tint(r.title) }}><div className="flex items-center gap-3"><Plate title={r.title} recipe={r} size={84} /><span><b className="block text-lg leading-tight">{r.title}</b><span className="mt-1 flex gap-3 opacity-75">{r.minutes && <span className="flex items-center gap-1"><Icon name="timer" size={18} />{r.minutes}</span>}{r.servings && <span className="flex items-center gap-1"><Icon name="users" size={18} />{r.servings}</span>}</span></span></div><div className="mt-3 flex flex-wrap gap-x-3 gap-y-2">{r.ingredients.map((i, k) => <span key={k} className="flex items-center gap-1 text-sm"><Pic name={i.name} size={24} />{i.amount ? formatAmount(i.amount) : i.name}</span>)}</div></div>)}
      {result.kind === 'week' && <><div className="mt-2 flex items-center justify-center gap-1"><IconButton name="caret-left" label="Eine Woche früher" onClick={() => setWeeks(weeks - 1)} /><b className="min-w-36 text-center">ab {dayLabel(addDays(result.days[0]!.date, weeks * 7))}</b><IconButton name="caret-right" label="Eine Woche später" onClick={() => setWeeks(weeks + 1)} /></div>
        {result.days.map((d, k) => { const known = store.recipes.find((r) => (d.url && r.url === d.url) || r.title.toLowerCase() === d.title.toLowerCase()); return <div key={k} className="flex min-h-15 items-center gap-3 border-t border-line"><b className="w-7 text-mute">{d.date === result.days[k - 1]?.date ? '' : dayLabel(d.date).slice(0, 2)}</b><Plate title={d.title} recipe={known ?? d.recipe} size={44} /><span className="flex-1 leading-tight font-semibold">{d.title}</span>{d.url && isCookidoo(d.url) && <LinkOut url={d.url} title={d.title} />}</div> })}</>}
      {result.kind === 'dishes' && result.dishes.map((d, k) => <div key={k} className="flex min-h-13 items-center gap-3 border-t border-line font-semibold"><span className="flex-1">{d.title || d.url}</span>{d.url && isCookidoo(d.url) && <LinkOut url={d.url} title={d.title} />}</div>)}
      {result.kind === 'links' && result.links.map((l) => { const known = store.recipes.find((r) => r.url === l); return <div key={l} className="mt-3 flex items-center gap-3 rounded-[22px] bg-soft p-3"><Plate title={known?.title ?? result.title ?? 'Rezept'} recipe={known} size={64} /><span className="min-w-0 flex-1"><b className="block">{known?.title ?? result.title ?? 'Neues Rezept'}</b><span className="block truncate text-sm text-mute">{l.replace(/^https?:\/\//, '')}</span></span></div> })}
      {fix && <Sheet label="Korrigieren" title={fix.item.check ?? 'Ändern'} onClose={() => setFixing(undefined)}><form onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('zeile') ?? ''); setFixes((f) => ({ ...f, [fix.key]: v })); setFixing(undefined) }}><input id="zeile" name="zeile" className="field" defaultValue={fixes[fix.key] ?? fix.item.raw} aria-label="Zeile" autoComplete="off" enterKeyHint="done" /><button className="btn btn-blue mt-3 w-full"><Icon name="check" />Fertig</button></form></Sheet>}
    </Sheet>
  )
}
