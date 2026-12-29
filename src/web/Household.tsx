import { useState } from 'react'
import type { Go } from './alt.tsx'
import { Pic } from './food.tsx'
import { MONTHS, thisMonth } from './Season.tsx'
import { useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { Avatar, Icon, Sheet, Stepper, useToast } from './alt.tsx'

export function Household({ go, onClose }: { go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), s = store.settings, [who, setWho] = useState<string>(), [staples, setStaples] = useState(false), [fresh, setFresh] = useState('')
  const set = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'setting', id: 'app', patch }])
  const person = store.member(who)
  const Tile = ({ icon, label, on, onClick }: { icon: SymbolName; label: string; on?: boolean; onClick: () => void }) => <button className={`tile justify-center gap-2 ${on ? 'bg-plate text-white' : ''}`} aria-pressed={on} onClick={onClick}><Icon name={icon} size={32} fill={Boolean(on)} /><span className="name">{label}</span></button>
  return (
    <Sheet label="Haushalt" title={<span className="font-sign text-[30px] font-normal text-blue">Küchenzettel</span>} onClose={onClose}>
      <div className="flex justify-center gap-4 pt-3 pb-1">
        {store.members.map((m) => <button key={m.id} className={`rounded-full p-1 ${who === m.id ? 'bg-plate' : ''}`} aria-label={`${m.name}, Details`} aria-expanded={who === m.id} onClick={() => setWho(who === m.id ? undefined : m.id)}><Avatar who={m} size={72} /></button>)}
        <button className="m-1 grid size-18 place-items-center rounded-full border-2 border-dashed border-line text-blue" aria-label="Per Link einladen" onClick={() => toast({ icon: 'link', text: 'Hier teilst du später den Einladungslink' })}><Icon name="user-plus" size={28} /></button>
      </div>
      {person && <div className="mt-2 rounded-[18px] bg-soft px-4 py-3 text-center"><b className="flex items-center justify-center gap-1.5 text-lg">{person.name}{person.role === 'owner' && <Icon name="crown" size={18} fill className="text-warn" />}</b><span className="text-mute">kocht {store.plan.filter((e) => e.cook === person.id && e.date).length} Gerichte</span></div>}
      <div className="tiles mt-5">
        <Tile icon="clock-counter-clockwise" label="Verlauf" onClick={go.history} />
        <Tile icon="leaf" label={`Saison ${MONTHS[thisMonth() - 1]}`} onClick={go.season} />
        <Tile icon="download-simple" label="Sicherung" onClick={() => toast({ icon: 'download-simple', text: 'Kommt mit der fertigen App' })} />
        <Tile icon="lightning" label="Sofort senden" on={s.quickSend} onClick={() => store.setDevice({ quickSend: !s.quickSend })} />
        <Tile icon="fork-knife" label="Gericht in Bring!" on={s.showDishes} onClick={() => set('Gericht in Bring!', { showDishes: !s.showDishes })} />
        <Tile icon="prohibit" label="Nie einkaufen" on={staples} onClick={() => setStaples(!staples)} />
      </div>
      {staples && <div className="mt-2.5 rounded-[18px] bg-soft p-3">
        <div className="grid grid-cols-4 gap-2">{s.staples.map((n) => <button key={n} className="flex flex-col items-center gap-1 text-center text-xs font-medium" aria-label={`${n} entfernen`} onClick={() => set('Grundzutaten geändert', { staples: s.staples.filter((x) => x !== n) })}><span className="relative"><Pic name={n} size={42} /><span className="absolute -top-1 -right-2 grid size-5 place-items-center rounded-full bg-bg text-mute"><Icon name="x" size={12} /></span></span>{n}</button>)}</div>
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); const n = fresh.trim(); if (n) set('Grundzutaten geändert', { staples: [...new Set([...s.staples, n])] }); setFresh('') }}><input id="grund" className="field !bg-bg" placeholder="z. B. Essig" aria-label="Grundzutat hinzufügen" value={fresh} onChange={(e) => setFresh(e.target.value)} /></form>
      </div>}
      <div className="mt-4 flex min-h-14 items-center justify-between"><span className="flex items-center gap-3 font-semibold"><Icon name="users" className="text-mute" />Portionen</span><Stepper label="Übliche Portionen" value={s.servings} onChange={(servings) => set('Portionen eingestellt', { servings })} /></div>
      <p className="mt-4 mb-0 text-center text-xs text-mute">Entwurf mit Beispieldaten. Bring! ist nachgestellt, nicht verbunden mit Bring! oder Cookidoo.</p>
    </Sheet>
  )
}
