// Einstellungen: eine Seite. Die Zeilen entstehen aus settings.ts, eine neue Einstellung braucht hier nichts.
import { useState, type ReactNode } from 'react'
import { DEVICE_SETTINGS, HOUSEHOLD_SETTINGS, type Group, type Setting } from '../core/settings.ts'
import { shown } from './bereiche.ts'
import type { Go } from './go.ts'
import { useStore, type Settings as Values } from './store.ts'
import { Avatar, Heading, Icon, IconButton, Sheet, Stepper, Switch, useToast } from './ui.tsx'

const ROLE: Record<string, string> = { owner: 'hat den Haushalt angelegt', member: 'Mitglied', guest: 'Gast' }
const big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
type Row = { key: keyof Values; setting: Setting; device: boolean }
const ROWS: Row[] = [...Object.entries(HOUSEHOLD_SETTINGS).map(([key, setting]) => ({ key, setting, device: false })), ...Object.entries(DEVICE_SETTINGS).map(([key, setting]) => ({ key, setting, device: true }))].filter((r) => !('hidden' in r.setting)) as Row[]

export function Settings({ go, onClose }: { go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), [who, setWho] = useState<string>(), person = store.member(who), me = store.backend.me, owner = store.member(me.id)?.role === 'owner', more = shown(store.settings).slice(4)
  const later = () => toast({ text: 'Das geht erst, wenn die App mit dem Server verbunden ist.' }) // Phase 2
  const link = (label: string, onClick: () => void, hint?: string) => <button className="row" onClick={onClick}><span className="min-w-0 flex-1 py-1.5 leading-tight">{label}{hint && <span className="block text-sm text-mute">{hint}</span>}</span><Icon name="caret-right" size={18} className="text-mute" /></button>
  const rows = (group: Group) => ROWS.filter((r) => r.setting.group === group).map((r) => <Line key={r.key} row={r} />)
  return (
    <Sheet tall label="Einstellungen" onClose={onClose}>
      <Heading>Wir</Heading>
      <div className="flex flex-wrap items-center gap-2 border-t border-line py-3">
        {store.members.map((m) => <button key={m.id} className={`rounded-full p-1 ${who === m.id ? 'bg-plate' : ''}`} aria-label={m.name} aria-expanded={who === m.id} onClick={() => setWho(who === m.id ? undefined : m.id)}><Avatar who={m} size={48} /></button>)}
        <button className="link pl-2" onClick={later}>Einladen</button>
      </div>
      {person && <div className="flex min-h-13 items-center gap-3 pb-2"><span className="min-w-0 flex-1 leading-tight"><b>{person.name}</b><span className="block text-sm text-mute">{ROLE[person.role] ?? person.role}</span></span>{person.id === me.id ? <button className="link text-bad" onClick={later}>Austreten</button> : owner && <button className="link text-bad" onClick={later}>Entfernen</button>}</div>}
      {rows('wir')}
      {owner && link('Einladungen zurückziehen', later, 'Alle verschickten Links gelten dann nicht mehr')}

      <Heading>Essen</Heading>{rows('essen')}
      <Heading>Einkauf</Heading>{link('Listen verwalten', () => go.open('lists'))}{rows('einkauf')}
      <Heading>Vorrat</Heading>{rows('vorrat')}
      <Heading>Aussehen auf diesem Handy</Heading>{rows('aussehen')}
      {more.length > 0 && <><Heading>Mehr</Heading>{more.map((b) => <div key={b.id}>{link(b.name, () => go.tab(b.id))}</div>)}</>}

      <Heading>Konto</Heading>
      {link(`Bring! verbunden als ${me.name}`, later, 'Antippen, um neu zu verbinden')}
      {link('Bring! trennen', later)}
      {link('Abmelden', later)}
      {link('Überall abmelden', later, 'Zum Beispiel, wenn ein Handy weg ist')}

      <Heading>Daten</Heading>
      {link('Sicherung laden', later)}
      {owner && link('Sicherung einspielen', later)}
      <Danger label="Konto löschen" text="Dein Zugang und deine Verbindung zu Bring! werden gelöscht. Der Haushalt bleibt für die anderen." onConfirm={later} />
      {owner && <Danger label="Haushalt löschen" text="Woche, Rezepte und Vorräte sind dann für alle weg. Die Listen in Bring! bleiben." word={store.settings.name} onConfirm={later} />}
      <p className="m-0 border-t border-line pt-4 text-sm text-mute">Inoffiziell, nicht verbunden mit Bring! oder Cookidoo.</p>
    </Sheet>
  )
}

function Line({ row: r }: { row: Row }) {
  const s = r.setting, store = useStore(), toast = useToast(), [open, setOpen] = useState(false), value = store.settings[r.key] as unknown
  const save = (v: unknown, said = `${s.label}: ${typeof v === 'boolean' ? (v ? 'an' : 'aus') : String(v)}`) => {
    if (r.device) return store.setDevice({ [r.key]: v })
    const seq = store.do(said, [{ type: 'setting', id: 'app', patch: { [r.key]: v } }]); toast({ text: said, undo: () => store.undo(seq) })
  }
  const hint = [s.hint, r.device && s.group !== 'aussehen' && 'Nur auf diesem Handy'].filter(Boolean).join('. ')
  const line = (control: ReactNode, Tag: 'label' | 'div' = 'div') => <Tag className="row"><span className="min-w-0 flex-1 py-1.5 leading-tight">{s.label}{hint && <span className="block text-sm text-mute">{hint}</span>}</span>{control}</Tag>
  switch (s.kind) {
    case 'switch': return line(<Switch label={s.label} on={value as boolean} onChange={(on) => save(on)} />)
    case 'number': return line(<span className="-mr-2.5"><Stepper label={s.label} value={value as number} min={s.min} max={s.max} onChange={(n) => { if (n !== value) save(n) }} /></span>)
    case 'choice': return line(<select className="min-h-11 border-0 bg-transparent text-right font-semibold text-blue" value={value as string} onChange={(e) => save(e.target.value)}>{s.options.map((o) => <option key={o} value={o}>{big(o)}</option>)}</select>, 'label')
    case 'text': return line(<input key={value as string} className="h-11 w-40 rounded-xl border-0 bg-soft px-3" maxLength={80} enterKeyHint="done" defaultValue={value as string} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={(e) => { const t = e.target.value.trim(); if (!t) e.target.value = value as string; else if (t !== value) save(t) }} />, 'label')
    case 'words': return <>
      <button className="row" aria-expanded={open} onClick={() => setOpen(!open)}><span className="min-w-0 flex-1 py-1.5 leading-tight">{s.label}{!open && <span className="block truncate text-sm text-mute">{(value as string[]).join(', ') || 'nichts'}</span>}</span><Icon name={open ? 'caret-down' : 'caret-right'} size={18} className="text-mute" /></button>
      {open && <Words label={s.label} words={value as string[]} onChange={save} />}
    </>
    case 'map': return null
  }
}

function Words({ label, words, onChange }: { label: string; words: string[]; onChange: (words: string[], said: string) => void }) {
  const [text, setText] = useState(''), add = text.trim().slice(0, 80)
  return (
    <div className="pb-3">
      <form className="relative" onSubmit={(e) => { e.preventDefault(); if (add && !words.includes(add)) onChange([...words, add], `${label}: ${add}`); setText('') }}><Icon name="plus" size={20} className="absolute top-3.5 left-3.5 text-blue" /><input className="field !pl-11" aria-label={`${label}, hinzufügen`} placeholder="Dazu" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} /></form>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0 pt-2">{words.map((w) => <li key={w} className="flex items-center rounded-full bg-soft pl-4">{w}<IconButton name="x" label={`${w} entfernen`} size={16} className="text-mute" onClick={() => onChange(words.filter((x) => x !== w), `${w} wird wieder eingekauft`)} /></li>)}</ul>
    </div>
  )
}

// Löschen braucht zwei Schritte, beim Haushalt das Eintippen des Namens
function Danger({ label, text, word, onConfirm }: { label: string; text: string; word?: string; onConfirm: () => void }) {
  const [open, setOpen] = useState(false), [typed, setTyped] = useState(''), ready = !word || typed.trim() === word
  return <>
    <button className="row text-bad" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
    {open && <form className="grid gap-3 pb-4" onSubmit={(e) => { e.preventDefault(); if (ready) onConfirm() }}>
      <p className="m-0 text-[15px] text-mute">{text}</p>
      {word && <input className="field" aria-label={`Zum Löschen „${word}“ eintippen`} placeholder={`„${word}“ eintippen`} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}
      <button className="btn !bg-[#b3261e] text-white" disabled={!ready}>Endgültig löschen</button>
    </form>}
  </>
}
