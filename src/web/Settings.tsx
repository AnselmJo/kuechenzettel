// Einstellungen: eine Seite. Die Zeilen entstehen aus settings.ts, eine neue Einstellung braucht hier nichts.
import { Fragment, useRef, useState, type ReactNode } from 'react'
import { DEVICE_SETTINGS, HOUSEHOLD_SETTINGS, type Group, type Setting } from '../core/settings.ts'
import { shown } from './bereiche.ts'
import type { Go } from './go.ts'
import { today, useStore, type Account, type Settings as Values } from './store.ts'
import { Avatar, copy, Heading, Icon, IconButton, reason, Sheet, Stepper, Switch, useToast } from './ui.tsx'

const ROLE: Record<string, string> = { owner: 'hat den Haushalt angelegt', member: 'Mitglied', guest: 'Gast' }
const big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const LOST = 'Woche, Rezepte und Vorräte werden mit gelöscht. Die Listen in Bring! bleiben.'
type Row = { key: keyof Values; setting: Setting; device: boolean }
const ROWS: Row[] = [...Object.entries(HOUSEHOLD_SETTINGS).map(([key, setting]) => ({ key, setting, device: false })), ...Object.entries(DEVICE_SETTINGS).map(([key, setting]) => ({ key, setting, device: true }))].filter((r) => !('hidden' in r.setting)) as Row[]

export function Settings({ go, onClose }: { go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), [who, setWho] = useState<string>(), [invite, setInvite] = useState<string>(), file = useRef<HTMLInputElement>(null)
  const person = store.member(who), me = store.backend.me, owner = store.member(me.id)?.role === 'owner', more = shown(store.settings).slice(4), { account } = store.backend
  const alone = store.members.length === 1
  // Alles, was das Konto betrifft, braucht den Server. Im Entwurf gibt es keinen
  const act = (work: (a: Account) => Promise<unknown>, said?: string) => () => {
    if (!account) return toast({ text: 'Das geht nur in der echten App.' })
    void work(account).then(() => { if (said) toast({ text: said }) }, (error: unknown) => toast({ text: reason(error), tone: 'bad' }))
  }
  const link = (label: string, onClick: () => void, hint?: string) => <button className="row" onClick={onClick}><span className="min-w-0 flex-1 py-2 leading-tight">{label}{hint && <span className="block text-sm text-mute">{hint}</span>}</span><Icon name="caret-right" size={18} className="text-mute" /></button>
  const rows = (group: Group) => ROWS.filter((r) => r.setting.group === group).map((r) => <Line key={r.key} row={r} />), box = (...children: ReactNode[]) => <div className="card px-4">{children.map((c, i) => <Fragment key={i}>{c}</Fragment>)}</div>
  const save = async (a: Account) => { const url = URL.createObjectURL(await a.backup()); Object.assign(document.createElement('a'), { href: url, download: `kuechenzettel-${today()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 60_000) }
  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => { const picked = e.target.files?.[0]; e.target.value = ''; if (!picked) return; let data: unknown; try { data = JSON.parse(await picked.text()) } catch { return toast({ text: 'Das ist keine Sicherung vom Küchenzettel.', tone: 'bad' }) } act((a) => a.restore(data), 'Sicherung eingespielt')() }
  return (
    <Sheet tall label="Einstellungen" onClose={onClose}>
      <Heading>Wir</Heading>
      {box(
        <div className="flex flex-wrap items-center gap-2 py-3">
          {store.members.map((m) => <button key={m.id} className={`rounded-full p-1 ${who === m.id ? 'bg-plate' : ''}`} aria-label={m.name} aria-expanded={who === m.id} onClick={() => setWho(who === m.id ? undefined : m.id)}><Avatar who={m} size={50} /></button>)}
          <button className="chip gap-2" onClick={act(async (a) => setInvite(await a.invite()))}><Icon name="user-plus" size={22} />Einladen</button>
        </div>,
        person && <div className="row pb-1"><span className="min-w-0 flex-1 leading-tight"><b>{person.name}</b><span className="block text-sm text-mute">{ROLE[person.role] ?? person.role}</span></span></div>,
        person && (person.id === me.id ? <Danger label="Austreten" text={alone ? `Außer dir ist niemand hier. ${LOST}` : 'Du siehst diesen Haushalt danach nicht mehr. Für die anderen bleibt alles, wie es ist.'} button="Austreten" onConfirm={act((a) => a.remove(me.id))} /> : owner && <Danger label={`${person.name} entfernen`} text={`${person.name} verliert sofort den Zugang und braucht für die Rückkehr eine neue Einladung.`} button="Entfernen" onConfirm={act((a) => a.remove(person.id), `${person.name} ist entfernt`)} />),
        rows('wir'),
        owner && link('Einladungen zurückziehen', act((a) => a.dropInvites(), 'Alle Einladungen sind ungültig'), 'Alle verschickten Links gelten dann nicht mehr'),
        account && account.households.length > 1 && <label className="row">Haushalt<select className="ml-auto min-h-12 max-w-48 border-0 bg-transparent text-right font-semibold text-blue" value={account.home} onChange={(e) => account.switchTo(e.target.value)}>{account.households.map((h) => <option key={h.key} value={h.key}>{h.name}</option>)}</select></label>,
      )}

      <Heading>Essen</Heading>{box(link('Ideen bearbeiten', () => go.open('ideas')), rows('essen'))}
      <Heading>Einkauf</Heading>{box(link('Listen verwalten', () => go.open('lists'), 'Reihenfolge, feste Listen und Markierungen'), rows('einkauf'))}
      <Heading>Vorrat</Heading>{box(rows('vorrat'))}
      <Heading>Dieses Handy</Heading>{box(link('Startbildschirm und Teilen', () => go.open('phone'), 'Als App ablegen, Rezepte aus Cookidoo holen'), rows('aussehen'))}
      {more.length > 0 && <><Heading>Mehr</Heading>{box(...more.map((b) => link(b.name, () => go.tab(b.id))))}</>}

      <Heading>Konto</Heading>
      {box(
        !account || account.bring ? link(`Bring! verbunden als ${me.name}`, () => { if (account) void store.askBring(); else act(async () => {})() }, 'Antippen, um neu zu verbinden') : link('Mit Bring! verbinden', () => void store.askBring()),
        (!account || account.bring) && link('Bring! trennen', act((a) => a.forgetBring(), 'Bring! ist getrennt')),
        link('Abmelden', act((a) => a.signOut(false))),
        link('Überall abmelden', act((a) => a.signOut(true)), 'Zum Beispiel, wenn ein Handy weg ist'),
      )}

      <Heading>Daten</Heading>
      {box(
        link('Sicherung laden', act(save)),
        owner && link('Sicherung einspielen', () => file.current?.click(), 'Holt alles aus der Datei zurück'),
        <Danger label="Konto löschen" text={`Dein Zugang und deine Verbindung zu Bring! werden gelöscht. ${alone ? `Außer dir ist niemand im Haushalt. ${LOST}` : 'Der Haushalt bleibt für die anderen.'}`} onConfirm={act((a) => a.deleteAccount())} />,
        owner && <Danger label="Haushalt löschen" text="Woche, Rezepte und Vorräte sind dann für alle weg. Die Listen in Bring! bleiben." word={store.settings.name} onConfirm={act((a) => a.deleteHousehold())} />,
      )}
      <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Sicherung wählen" onChange={(e) => void restore(e)} />
      <p className="m-0 pt-5 text-sm text-mute">Inoffiziell, nicht verbunden mit Bring! oder Cookidoo.</p>
      {invite && <Invite url={invite} name={store.settings.name} onClose={() => setInvite(undefined)} />}
    </Sheet>
  )
}

function Invite({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const toast = useToast(), text = `Komm in unseren Küchenzettel „${name}“: ${url}`
  return (
    <Sheet label="Einladen" onClose={onClose} footer={<div className="flex gap-2"><button className={`btn flex-1 ${'share' in navigator ? '' : 'btn-go'}`} onClick={async () => toast({ text: (await copy(url)) ? 'Link kopiert' : 'Kopieren hat nicht geklappt' })}>Link kopieren</button>{'share' in navigator && <button className="btn btn-go flex-1" onClick={() => void navigator.share({ text }).then(onClose, () => { /* abgebrochen */ })}><Icon name="share" size={22} />Teilen</button>}</div>}>
      <p className="m-0">Schick diesen Link. Wer ihn öffnet, ist dabei, mit oder ohne Bring!-Konto.</p>
      <p className="card mt-3 mb-0 p-4 text-sm break-all text-mute">{url}</p>
      <p className="m-0 pt-3 text-sm text-mute">Er gilt drei Tage und für höchstens fünf Personen.</p>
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
    case 'text': return line(<input key={value as string} className="h-12 w-44 rounded-xl border-0 bg-soft px-3" maxLength={80} enterKeyHint="done" defaultValue={value as string} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={(e) => { const t = e.target.value.trim(); if (!t) e.target.value = value as string; else if (t !== value) save(t) }} />, 'label')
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
      <form className="relative" onSubmit={(e) => { e.preventDefault(); if (add && !words.includes(add)) onChange([...words, add], `${label}: ${add}`); setText('') }}><Icon name="plus" size={22} className="absolute inset-y-0 left-4 my-auto text-blue" /><input className="field !pl-11" aria-label={`${label}, hinzufügen`} placeholder="Dazu" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} /></form>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0 pt-2">{words.map((w) => <li key={w} className="flex items-center rounded-full bg-soft pl-4">{w}<IconButton name="x" label={`${w} entfernen`} size={16} className="text-mute" onClick={() => onChange(words.filter((x) => x !== w), `${w} wird wieder eingekauft`)} /></li>)}</ul>
    </div>
  )
}

// Löschen braucht zwei Schritte, beim Haushalt das Eintippen des Namens
function Danger({ label, text, word, button = 'Endgültig löschen', onConfirm }: { label: string; text: string; word?: string; button?: string; onConfirm: () => void }) {
  const [open, setOpen] = useState(false), [typed, setTyped] = useState(''), ready = !word || typed.trim() === word
  return <>
    <button className="row text-bad" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
    {open && <form className="grid gap-3 pb-4" onSubmit={(e) => { e.preventDefault(); if (ready) onConfirm() }}>
      <p className="m-0 text-sm text-mute">{text}</p>
      {word && <input className="field" aria-label={`Zum Löschen „${word}“ eintippen`} placeholder={`„${word}“ eintippen`} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}
      <button className="btn !bg-[#b3261e] text-white" disabled={!ready}>{button}</button>
    </form>}
  </>
}
