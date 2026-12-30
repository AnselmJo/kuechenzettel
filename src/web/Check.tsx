// Vor dem Senden durchgehen: eine Liste für die ganze Planung, jede Zutat einmal, egal aus wie vielen Gerichten.
// Haken weg heißt „haben wir noch“. Das gilt für alle Handys und kommt für diese Tage nicht wieder (demand.ts, decide).
import { useMemo, useState } from 'react'
import { decide, haveUntil, type Need } from '../core/demand.ts'
import { addDays } from '../core/import.ts'
import { eachPatch } from '../core/settings.ts'
import { formatAmount } from '../core/units.ts'
import { Pic } from './food.tsx'
import type { Checking } from './go.ts'
import { needsForRange, specOf, useSend } from './shop.ts'
import { today, useStore } from './store.ts'
import { Sheet, Stepper } from './ui.tsx'

const KEPT: Need['state'][] = ['new', 'more', 'less', 'home'] // darüber entscheidet der Haushalt, bei Vorrat und Grundzutaten gilt der Haken nur für dieses Mal

export function Check({ what, onClose }: { what: Checking; onClose: () => void }) {
  const store = useStore(), send = useSend(), { have, symbols } = store.settings
  const [days, setDays] = useState('days' in what ? what.days : 0), [flips, setFlips] = useState<Record<string, boolean>>({}), [busy, setBusy] = useState(false)
  // Ein Haken von eben zählt nur, solange es noch offen ist. Hat es inzwischen jemand gesendet, ginge es sonst doppelt hinaus
  const to = addDays(today(), days - 1), count = () => { const now = 'needs' in what ? { needs: what.needs, removed: [] } : needsForRange(today(), to); return { ...now, needs: now.needs.map((n) => ({ ...n, checked: n.state === 'sent' ? n.checked : flips[n.itemId] ?? n.checked })) } }
  const { needs, removed } = count()
  // Beim Antippen bleibt jede Zeile, wo sie war
  const first = useMemo(() => new Map(needs.filter((n) => n.state !== 'sent').map((n, at) => [n.itemId, { at, home: !n.checked, had: n.checked ? haveUntil(have, n.itemId) : undefined }])), [days]) // eslint-disable-line
  const rows = needs.filter((n) => n.state !== 'sent' || first.has(n.itemId)).sort((a, b) => (first.get(a.itemId)?.at ?? 999) - (first.get(b.itemId)?.at ?? 999))
  const isHome = (n: Need) => first.get(n.itemId)?.home ?? !n.checked, fresh = rows.filter((n) => !isHome(n)), home = rows.filter(isHome), chosen = rows.filter((n) => n.checked).length

  const flip = (n: Need) => {
    const on = !n.checked
    if ('needs' in what || !(KEPT.includes(n.state) || haveUntil(have, n.itemId))) return setFlips({ ...flips, [n.itemId]: on })
    const had = first.get(n.itemId)?.had, next = { ...decide(have, [{ ...n, checked: on }], to, today()), ...(on && had && { [n.itemId]: had }) }
    store.do(on ? 'Doch kaufen' : 'Haben wir noch', [{ type: 'setting', id: 'app', patch: eachPatch('have', next) }], { items: [n.name] })
  }
  const go = async () => { if (!chosen) return onClose(); setBusy(true); if (await send(rows, { removed, recount: count, ...('needs' in what && { onSent: (done: Need[]) => setFlips((f) => ({ ...f, ...Object.fromEntries(done.map((n) => [n.itemId, false])) })) }) })) onClose(); else setBusy(false) }
  const row = (n: Need) => {
    const amount = n.state === 'less' || (n.state === 'sent' && haveUntil(have, n.itemId)) ? n.delta.flatMap((d) => d.amounts).map((a) => formatAmount({ ...a, value: Math.abs(a.value) })).join(' + ') : specOf(n), [size = '', ...extra] = amount.split(' · ')
    const why = !n.checked && isHome(n) && n.state !== 'home' ? n.hint : n.state === 'less' || n.state === 'more' ? n.hint : undefined
    return (
      <label key={n.itemId} className="row cursor-pointer">
        <input type="checkbox" className="check" checked={n.checked} disabled={busy || (n.state === 'sent' && !haveUntil(have, n.itemId))} onChange={() => flip(n)} />
        {symbols && <Pic name={n.name} size={26} className={n.checked ? '' : 'opacity-50'} />}
        <span className={`min-w-0 flex-1 py-1.5 leading-tight ${n.checked ? '' : 'text-mute'}`}>
          <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="wrap-break-word hyphens-auto">{n.name}</span><span className="ml-auto text-sm text-mute">{size}</span></span>
          <span className="block truncate text-sm text-mute">{!n.checked && why ? why : [why, ...extra, n.dishes.join(', ')].filter(Boolean).join(' · ')}</span>
        </span>
      </label>
    )
  }
  return (
    <Sheet label="Was wird gebraucht?" onClose={onClose} footer={<button className="btn btn-go w-full" disabled={busy} onClick={() => void go()}>{busy ? 'Wird gesendet …' : chosen ? `${chosen} an Bring!` : 'Fertig'}</button>}>
      <p className="m-0 pb-2 text-mute">Haken weg bei allem, was noch da ist.</p>
      {days > 0 && <div className="flex min-h-12 items-center justify-between"><span>Tage ab heute</span><Stepper label="Tage" value={days} max={28} onChange={setDays} /></div>}
      {fresh.length > 0 ? <div className="card px-4">{fresh.map(row)}</div> : <p className="m-0 py-3 text-mute">Für diese Tage ist nichts offen.</p>}
      {home.length > 0 && <><h3 className="m-0 pt-5 pb-2 text-base font-bold">Wohl im Haus</h3><div className="card px-4">{home.map(row)}</div></>}
    </Sheet>
  )
}
