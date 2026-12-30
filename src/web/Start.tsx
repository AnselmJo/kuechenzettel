// Vor der App: Anmelden, Einladung, Haushalt finden oder anlegen. Danach liegt die Woche da, der Cursor steht auf heute.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { List } from '../core/lists.ts'
import { DIETS, type Diet } from '../core/diet.ts'
import { App } from './App.tsx'
import { api, ApiError, keep, kept, lastHome, Live, type Me } from './live.ts'
import { retryLinks } from './links.ts'
import { store, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { Icon, reason, Sheet } from './ui.tsx'

interface Signed { name: string; lists: List[]; found: { key: string; name: string }[]; household?: string }
type View = { at: 'wait' } | { at: 'lost'; text: string } | { at: 'login' } | { at: 'invited'; me: Me } | { at: 'home'; signed?: Signed } | { at: 'app'; fresh: boolean }

// Der Einladungslink trägt sein Geheimnis hinter dem #. Aus der Adresse kommt es sofort heraus
const invitation = () => {
  if (location.pathname !== '/einladung') return undefined
  const secret = location.hash.slice(1)
  history.replaceState(null, '', '/')
  return secret || undefined
}

// demo: Entwurf ohne Server, sonst undefined
export function Start({ demo }: { demo?: () => Promise<void> }) {
  const [view, setView] = useState<View>({ at: 'wait' }), [invite, setInvite] = useState(invitation), [why, setWhy] = useState(''), code = useRef('')
  const enter = useCallback(async (key: string, setup?: { diet: Diet }) => {
    setView({ at: 'wait' })
    const me = await api<Me>('GET', '/api/ich')
    const live = new Live(me, key, (text = '') => { setWhy(text); void look() })
    const late = setTimeout(() => setView({ at: 'lost', text: 'Die Verbindung kommt gerade nicht zustande.' }), 12_000)
    await live.open()
    clearTimeout(late)
    if (setup && setup.diet !== store.settings.diet) store.do(`Ernährung: ${setup.diet}`, [{ type: 'setting', id: 'app', patch: { diet: setup.diet } }])
    keep('kennt', '1')
    setInvite(undefined); setView({ at: 'app', fresh: Boolean(setup) })
    void live.loadCatalog(); setTimeout(retryLinks, 3000)
  }, [])
  const look = useCallback(async (invited?: string) => {
    setView({ at: 'wait' })
    try {
      const me = await api<Me>('GET', '/api/ich')
      if (invited) return setView({ at: 'invited', me })
      const key = me.households.find((h) => h.key === lastHome())?.key ?? me.households[0]?.key
      if (key) await enter(key)
      else if (me.bring) setView({ at: 'home' })
      else { await api('POST', '/api/abmelden', {}); setView({ at: 'login' }) } // Gast ohne Haushalt: hier geht es nur mit neuer Einladung weiter
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return setView({ at: 'login' })
      if (demo && !(error instanceof ApiError && error.kind !== 'error')) { await demo(); return setView({ at: 'app', fresh: false }) }
      setView({ at: 'lost', text: error instanceof ApiError ? error.message : 'Der Küchenzettel ist gerade nicht erreichbar. Bist du online?' })
    }
  }, [demo, enter])
  useEffect(() => { void look(invite) }, []) // nur beim Öffnen

  switch (view.at) {
    case 'app': return <App fresh={view.fresh} notice={why} />
    case 'wait': return <Frame><p className="wait m-0 text-center text-mute" role="status">Einen Moment …</p></Frame>
    case 'lost': return <Frame><p className="m-0 text-center text-lg">{view.text}</p><button className="btn btn-go w-full" onClick={() => location.reload()}>Nochmal versuchen</button></Frame>
    case 'invited': return <Join invite={invite!} me={view.me} onDone={enter} onSkip={() => { setInvite(undefined); void look() }} />
    case 'login': return <Login why={why} invite={invite} onDone={(signed, typed) => { code.current = typed; if (signed.household) void enter(signed.household); else setView({ at: 'home', signed }) }} />
    case 'home': return <Home why={why} signed={view.signed} code={code.current} onDone={enter} onOut={async () => { await api('POST', '/api/abmelden', {}); await look() }} />
  }
}

const Frame = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="app grid content-start gap-5 px-5 pt-[max(9vh,2.5rem)] pb-10">
    <header className="grid justify-items-center gap-1"><span className="grid size-20 place-items-center rounded-[26px] bg-plate text-white shadow-lg"><Icon name="cooking-pot" size={46} /></span><h1 className="m-0 pt-2 font-sign text-[2.4rem] leading-none font-normal text-blue">Küchenzettel</h1>{title && <p className="m-0 pt-1 text-center text-lg">{title}</p>}</header>
    {children}
  </div>
)
const Field = ({ label, hint, ...rest }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="grid gap-1.5"><span className="font-semibold">{label}</span>{hint && <span className="-mt-1 text-sm text-mute">{hint}</span>}<input className="field" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...rest} /></label>
const Wrong = ({ text }: { text: string }) => (text ? <p className="m-0 font-semibold text-bad" role="alert">{text}</p> : null)

// Senden mit Sperre gegen Doppeltippen und einer Meldung, wenn es nicht klappt
function useWork() {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('')
  const run = async (work: () => Promise<void>) => { if (busy) return; setBusy(true); setBad(''); try { await work() } catch (error) { setBad(reason(error)) } setBusy(false) }
  return { busy, bad, run }
}
function BringFields() {
  const [show, setShow] = useState(false)
  return <>
    <Field label="E-Mail bei Bring!" name="email" type="email" inputMode="email" autoComplete="username" required maxLength={200} />
    <Field label="Passwort bei Bring!" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required maxLength={500} />
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="check" checked={show} onChange={(e) => setShow(e.target.checked)} />Passwort zeigen</label>
    <p className="m-0 text-sm text-mute">Dein Passwort wird nicht gespeichert. Es geht einmal an Bring!, danach ist das Handy verbunden.</p>
  </>
}
const read = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>

const HELLO: [SymbolName, string, string][] = [
  ['calendar-blank', 'Woche planen', 'Ein Name genügt, oder ein Link aus Cookidoo'],
  ['shopping-cart-simple', 'Einkaufen mit Bring!', 'Zutaten mit einem Tipp auf eure Liste'],
  ['user-plus', 'Gemeinsam', 'Alle im Haushalt sehen sofort dasselbe'],
]
// Zuerst kurz, worum es geht. Wer schon einmal angemeldet war, landet gleich beim Formular
function Login({ why, invite, onDone }: { why: string; invite: string | undefined; onDone: (signed: Signed, code: string) => void }) {
  const { busy, bad, run } = useWork(), [home, setHome] = useState<string>(), [step, setStep] = useState<'hello' | 'bring' | 'guest'>(!invite && (why || kept('kennt')) ? 'bring' : 'hello'), [ended, setEnded] = useState(false)
  useEffect(() => { if (invite) api<{ name: string }>('POST', '/api/einladung/ansehen', { invite }).then((r) => setHome(r.name), () => setEnded(true)) }, [invite])
  const invited = invite && !ended, back = <button type="button" className="link justify-self-center" onClick={() => setStep('hello')}>Zurück</button>
  if (step === 'hello') return (
    <Frame title={invited ? `Einladung zu „${home ?? '…'}“` : 'Was essen wir, und was fehlt noch?'}>
      {ended && <p className="card m-0 px-5 py-3 text-warn" role="status">Diese Einladung ist abgelaufen. Lass dir eine neue schicken.</p>}
      <ul className="card m-0 grid list-none gap-4 p-5">{HELLO.map(([icon, title, text]) => <li key={icon} className="flex items-center gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-soft text-blue"><Icon name={icon} size={28} /></span><span className="leading-snug"><b className="block">{title}</b><span className="text-mute">{text}</span></span></li>)}</ul>
      <div className="grid gap-3">
        <button className="btn btn-go" onClick={() => setStep('bring')}>{invited ? 'Mit Bring! mitmachen' : 'Los geht’s'}</button>
        {invited && <button className="btn" onClick={() => setStep('guest')}>Ohne Bring!-Konto mitmachen</button>}
      </div>
      <p className="m-0 text-center text-sm text-mute">Kostenlos und ohne Werbung. Nicht verbunden mit Bring! oder Cookidoo</p>
    </Frame>
  )
  if (step === 'guest' && invited) return (
    <Frame title={`Einladung zu „${home ?? '…'}“`}>
      <form className="card grid gap-4 p-5" onSubmit={(e) => { e.preventDefault(); const { name = '' } = read(e.currentTarget); void run(async () => { const r = await api<{ name: string; household: string }>('POST', '/api/gast', { name, invite }); onDone({ name: r.name, lists: [], found: [], household: r.household }, '') }) }}>
        <Field label="Wie heißt du?" name="name" required maxLength={40} autoComplete="given-name" autoCapitalize="words" autoFocus />
        <Wrong text={bad} /><button className="btn btn-go" disabled={busy}>{busy ? 'Einen Moment …' : 'Mitmachen'}</button>{back}
      </form>
    </Frame>
  )
  return (
    <Frame title={invited ? `Einladung zu „${home ?? '…'}“` : 'Mit Bring! anmelden'}>
      {(why || ended) && <p className="card m-0 px-5 py-3 text-warn" role="status">{ended ? 'Diese Einladung ist abgelaufen. Lass dir eine neue schicken.' : why}</p>}
      <form className="card grid gap-4 p-5" onSubmit={(e) => { e.preventDefault(); const { email = '', password = '', code = '' } = read(e.currentTarget); void run(async () => onDone(await api<Signed>('POST', '/api/anmelden', { email, password, ...(invited ? { invite } : { code }) }), code)) }}>
        {!invited && <Field label="Hauscode" hint="Kennst du ihn nicht? Lass dir einen Einladungslink schicken, dann brauchst du keinen" name="code" type="password" autoComplete="off" required maxLength={200} />}
        <BringFields />
        <Wrong text={bad} /><button className="btn btn-go" disabled={busy}>{busy ? 'Einen Moment …' : 'Anmelden'}</button>
        {back}
      </form>
    </Frame>
  )
}

function Join({ invite, me, onDone, onSkip }: { invite: string; me: Me; onDone: (key: string) => Promise<void>; onSkip: () => void }) {
  const { busy, bad, run } = useWork(), [home, setHome] = useState<string>()
  useEffect(() => { void run(async () => setHome((await api<{ name: string }>('POST', '/api/einladung/ansehen', { invite })).name)) }, []) // nur beim Öffnen
  return (
    <Frame title={home ? `${me.name}, du bist in „${home}“ eingeladen` : 'Einladung'}>
      <div className="card grid gap-3 p-5"><Wrong text={bad} />
        {home && <button className="btn btn-go" disabled={busy} onClick={() => void run(async () => onDone((await api<{ household: string }>('POST', '/api/beitreten', { invite })).household))}>{busy ? 'Einen Moment …' : 'Beitreten'}</button>}
        <button className="btn" onClick={onSkip}>Nicht jetzt</button></div>
    </Frame>
  )
}

function Home({ why, signed, code, onDone, onOut }: { why: string; signed: Signed | undefined; code: string; onDone: (key: string, setup?: { diet: Diet }) => Promise<void>; onOut: () => Promise<void> }) {
  const { busy, bad, run } = useWork(), [lists, setLists] = useState(signed?.lists), [list, setList] = useState(signed?.lists[0]?.listUuid), [diet, setDiet] = useState<Diet>('alles'), [make, setMake] = useState(!signed?.found.length), [taken, setTaken] = useState<string>()
  useEffect(() => { if (!lists) void run(async () => { const all = await api<List[]>('GET', '/api/bring/listen'); setLists(all); setList(all[0]?.listUuid) }) }, []) // nur beim Öffnen
  const join = (household: string) => void run(async () => onDone((await api<{ household: string }>('POST', '/api/beitreten', { household })).household))
  if (!make) return (
    <Frame title={`Hallo ${signed!.name}`}>
      <div className="card grid gap-3 p-5"><p className="m-0">Auf deinen Bring!-Listen gibt es schon einen Haushalt:</p>
        {signed!.found.map((h) => <button key={h.key} className="btn btn-go" disabled={busy} onClick={() => join(h.key)}>„{h.name}“ beitreten</button>)}
        <Wrong text={bad} /><button className="btn" onClick={() => setMake(true)}>Neuen Haushalt anlegen</button></div>
    </Frame>
  )
  return (
    <Frame title="Euer Haushalt">
      {why && <p className="card m-0 px-5 py-3 text-warn" role="status">{why}</p>}
      <form className="card grid gap-5 p-5" onSubmit={(e) => { e.preventDefault(); const typed = read(e.currentTarget); void run(async () => {
        try { await onDone((await api<{ household: string }>('POST', '/api/haushalt', { name: typed.name, listUuid: list, code: code || typed.code })).household, { diet }) } catch (error) { if ((error as ApiError).kind === 'exists') setTaken(`liste:${list}`); throw error }
      }) }}>
        <Field label="Name" name="name" defaultValue="Zuhause" required maxLength={60} autoCapitalize="words" />
        {lists && lists.length > 0 && <fieldset className="m-0 grid gap-2 border-0 p-0"><legend className="p-0 pb-2 font-semibold">Wohin sollen die Zutaten der Woche?</legend><div className="flex flex-wrap gap-2">{lists.map((l) => <button key={l.listUuid} type="button" className="chip" aria-pressed={list === l.listUuid} onClick={() => { setList(l.listUuid); setTaken(undefined) }}>{l.name}</button>)}</div><p className="m-0 text-sm text-mute">Deine anderen Listen sind trotzdem dabei.</p></fieldset>}
        <fieldset className="m-0 border-0 p-0"><legend className="p-0 pb-2 font-semibold">Wie esst ihr?</legend><div className="flex flex-wrap gap-2">{DIETS.map((d) => <button key={d} type="button" className="chip" aria-pressed={diet === d} onClick={() => setDiet(d)}>{d}</button>)}</div></fieldset>
        {!code && <Field label="Hauscode" hint="Den kennt, wer den Küchenzettel eingerichtet hat" name="code" type="password" autoComplete="off" required maxLength={200} />}
        <Wrong text={bad} />
        {taken ? <button type="button" className="btn btn-go" disabled={busy} onClick={() => join(taken)}>Beitreten</button> : <button className="btn btn-go" disabled={busy}>{busy ? 'Einen Moment …' : 'Los geht’s'}</button>}
        <button type="button" className="link justify-self-center" onClick={() => void run(onOut)}>Abmelden</button>
      </form>
    </Frame>
  )
}

// Mitten in der App: Bring! will neu verbunden werden. Danach geht es ohne neue Eingabe weiter
export function Connect() {
  const { backend, asking } = useStore(), { busy, bad, run } = useWork()
  return (
    <Sheet label="Mit Bring! verbinden" onClose={() => asking?.(false)}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const { email = '', password = '' } = read(e.currentTarget); void run(async () => { await backend.account!.connectBring(email, password); asking?.(true) }) }}>
        <BringFields /><Wrong text={bad} /><button className="btn btn-go" disabled={busy}>{busy ? 'Einen Moment …' : 'Verbinden'}</button>
      </form>
    </Sheet>
  )
}
