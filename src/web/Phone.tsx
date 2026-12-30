// Handy einrichten: als App ablegen und Rezepte aus Cookidoo hierher teilen. Zwei kurze Anleitungen, je nach Gerät.
// Die Namen der iPhone-Aktionen stehen genau so in den deutschen Systemtexten von Apple.
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { install, offered, onOffer, realApp } from './install.ts'
import { copy, Heading, Icon, Sheet, useToast } from './ui.tsx'

const Steps = ({ children }: { children: ReactNode[] }) => <ol className="card m-0 list-none px-4 py-1">{children.map((c, i) => <li key={i} className="flex gap-3 border-t border-line py-3 leading-snug first:border-t-0"><b className="grid size-7 shrink-0 place-items-center rounded-full bg-soft text-sm text-blue">{i + 1}</b><span className="min-w-0 flex-1">{c}</span></li>)}</ol>

export function Phone({ onClose }: { onClose: () => void }) {
  const toast = useToast(), android = /Android/.test(navigator.userAgent), [apple, setApple] = useState(!android), address = `${location.origin}/teilen?text=`, ready = useSyncExternalStore(onOffer, offered)
  const take = (text: string) => async () => toast({ text: (await copy(text)) ? 'Adresse kopiert' : 'Kopieren hat nicht geklappt' })
  return (
    <Sheet tall label="Startbildschirm und Teilen" onClose={onClose}>
      <div className="flex gap-2" role="group" aria-label="Welches Handy?"><button className="chip" aria-pressed={apple} onClick={() => setApple(true)}>iPhone</button><button className="chip" aria-pressed={!apple} onClick={() => setApple(false)}>Android</button></div>

      <Heading>Als App ablegen</Heading>
      {apple ? <Steps>{[<>In Safari auf <b>Teilen</b> tippen, je nach iPhone erst auf <b>⋯</b></>, <><b>Zum Home-Bildschirm</b> wählen</>]}</Steps>
        : <>
          {android && !realApp() && <div className="card mb-3 p-4"><p className="m-0"><b className="text-warn">Mit diesem Browser klappt das Teilen nicht.</b> Er legt nur eine Verknüpfung ab. Öffne die Adresse in Chrome und mach dort weiter.</p><button className="btn mt-3 w-full gap-2 !px-3" onClick={take(location.origin)}><Icon name="copy" size={20} className="text-blue" />Adresse kopieren</button></div>}
          {ready && realApp() && <button className="btn btn-go mb-3 w-full" onClick={async () => { if (await install()) toast({ text: 'Wird installiert. Das dauert einen Moment' }) }}>Jetzt installieren</button>}
          <Steps>{[
            <>Diese Seite in <b>Chrome</b> öffnen. Andere Browser legen nur eine Verknüpfung ab, die beim Teilen fehlt</>,
            <>Oben rechts auf <b>⋮</b> tippen, <b>Zum Startbildschirm hinzufügen</b>, dann <b>Installieren</b></>,
            <>Kurz warten, dann Küchenzettel öffnen und einmal anmelden</>,
          ]}</Steps>
          <p className="m-0 pt-3 text-sm text-mute">Hast du schon ein Symbol aus einem anderen Browser? Lösche es vorher, sonst hast du zwei. Die echte App steht in den Einstellungen des Handys unter Apps.</p>
        </>}

      <Heading>Rezepte aus Cookidoo teilen</Heading>
      <p className="m-0 pb-3 text-mute">Das Rezept landet am nächsten freien Tag. Name und Zutaten kommen von selbst.</p>
      {apple ? <>
        <p className="m-0 pb-2 font-semibold">Einmal einrichten</p>
        <Steps>{[
          <>App <b>Kurzbefehle</b> öffnen, oben auf <b>+</b> tippen</>,
          <>Aktion <b>URL codieren</b> suchen und hinzufügen. In das leere Feld kommt <b>Kurzbefehleingabe</b></>,
          <>Aktion <b>URLs öffnen</b> hinzufügen. Dort diese Adresse einfügen und direkt dahinter <b>Text der codierten URL</b> wählen
            <button className="btn mt-2 w-full gap-2 !px-3 text-sm" onClick={take(address)}><Icon name="copy" size={20} className="text-blue" />Adresse kopieren</button></>,
          <>Unten auf <b>ⓘ</b> tippen und <b>Im Share-Sheet anzeigen</b> einschalten. Oben als Namen <b>Küchenzettel</b> eintragen</>,
        ]}</Steps>
        <p className="m-0 pt-5 pb-2 font-semibold">Danach immer so</p>
        <Steps>{[<>In Cookidoo beim Rezept auf <b>Teilen</b> tippen</>, <><b>Küchenzettel</b> wählen. Es öffnet sich Safari, dort meldest du dich beim ersten Mal an</>]}</Steps>
      </> : <Steps>{[<>Erst als App ablegen, siehe oben</>, <>In Cookidoo beim Rezept auf <b>Teilen</b> tippen</>, <><b>Küchenzettel</b> wählen. Fehlt es in der ersten Reihe, auf <b>Mehr</b> tippen</>]}</Steps>}
      <p className="m-0 pt-5 pb-2 font-semibold">Ohne Einrichten</p>
      <Steps>{[<>In Cookidoo auf <b>Teilen</b>, dann auf <b>Kopieren</b> tippen</>, <>Hier in der Woche einen Tag antippen und einfügen</>]}</Steps>
    </Sheet>
  )
}
