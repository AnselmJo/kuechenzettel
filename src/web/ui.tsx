import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { isCookidoo } from '../core/import.ts'
import { MARKS, type Mark } from '../core/marks.ts'
import type { Member } from '../core/sync.ts'
import { SYMBOLS, SYMBOLS_FILLED, type SymbolName } from './symbols.ts'

export const Icon = ({ name, size = 24, fill = false, className = '' }: { name: SymbolName; size?: number; fill?: boolean; className?: string }) => (
  <svg className={`shrink-0 ${className}`} width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: (fill && SYMBOLS_FILLED[name]) || SYMBOLS[name] }} />
)
// Knopf nur aus Symbol. label wird vorgelesen und erscheint beim langen Drücken
export const IconButton = ({ name, label, onClick, fill, soft, className = '', size = 24, pressed }: { name: SymbolName; label: string; onClick: () => void; fill?: boolean; soft?: boolean; className?: string; size?: number; pressed?: boolean }) => (
  <button type="button" className={`icon ${soft ? 'icon-soft' : ''} ${className}`} aria-label={label} title={label} aria-pressed={pressed} onClick={(e) => { e.stopPropagation(); onClick() }}><Icon name={name} size={size} fill={Boolean(fill)} /></button>
)
// Öffnet das Rezept direkt: „TM“ für Cookidoo, Pfeil für andere Webseiten. Buchstaben statt Logo, das gehört uns nicht
export const LinkOut = ({ url, title }: { url: string; title: string }) => { const tm = isCookidoo(url); return <a className={`icon text-blue ${tm ? 'icon-soft' : ''}`} href={url} target="_blank" rel="noreferrer" aria-label={`${title} ${tm ? 'in Cookidoo' : 'im Netz'} öffnen`} onClick={(e) => e.stopPropagation()}>{tm ? <b className="text-[17px] tracking-tight">TM</b> : <Icon name="arrow-up-right" size={24} />}</a> }

// Rezeptfoto. Fehlt es, bleibt eine ruhige Farbfläche, je Name immer dieselbe
export function Thumb({ title, src, size = 52 }: { title: string; src?: string | undefined; size?: number }) {
  const [broken, setBroken] = useState(false), tone = [...title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 5
  if (src && !broken) return <img src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />
  return <span aria-hidden="true" className={`tone-${tone} grid shrink-0 place-items-center rounded-2xl`} style={{ width: size, height: size }}><Icon name="cooking-pot" size={size * 0.5} /></span>
}

// Markierungen: auf der Liste nur das kleine Zeichen in der Ecke, vorgelesen wird das Wort. Beim Umschalten stehen beide da
export const MarkTags = ({ marks, className = '' }: { marks?: Mark[] | undefined; className?: string }) => (marks?.length ? <span className={`flex gap-1 ${className}`}>{MARKS.filter((m) => marks.includes(m.id)).map((m) => <span key={m.id} className={`mark mark-${m.id}`} title={m.name}><Icon name={m.id} size={14} /></span>)}</span> : null)
export const MarkPicker = ({ marks, onFlip, label = 'Markierung' }: { marks: Mark[]; onFlip: (m: Mark) => void; label?: string }) => <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>{MARKS.map((m) => <button key={m.id} type="button" className="chip flex-auto justify-center gap-1 !px-1.5 !text-[.84rem]"aria-pressed={marks.includes(m.id)} onClick={() => onFlip(m.id)}><Icon name={m.id} size={16} />{m.name}</button>)}</div>

// Weit nach rechts wischen löscht. Kürzer schnappt es zurück. Am linken Rand gehört das Wischen dem Handy
export function Swipe({ onAway, children }: { onAway: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ x: number; y: number; on: boolean }>(undefined), swiped = useRef(false), [far, setFar] = useState<boolean>() // undefined: gerade wird nicht gewischt
  const slide = (x: number, smooth = false) => { const el = box.current; if (el) { el.style.transition = smooth ? 'translate .18s' : ''; el.style.translate = x ? `${x}px` : '' } }
  const end = (e: React.PointerEvent) => {
    const f = from.current; from.current = undefined
    if (!f?.on) return
    const width = box.current!.offsetWidth, gone = e.type === 'pointerup' && e.clientX - f.x > width * 0.45
    slide(gone ? width : 0, true); setTimeout(() => { setFar(undefined); if (gone) { slide(0); onAway() } }, 180)
  }
  return (
    <div className="relative overflow-hidden rounded-xl">
      {far !== undefined && <span className={`absolute inset-y-0 right-2 left-0 flex items-center gap-2 rounded-xl pl-4 font-semibold text-white ${far ? 'bg-[#b3261e]' : 'bg-mute'}`} aria-hidden="true"><Icon name="trash" size={22} />{far ? 'Loslassen' : 'Löschen'}</span>}
      <div ref={box} className={`relative touch-pan-y ${far === undefined ? '' : 'bg-card'}`}
        onPointerDown={(e) => { swiped.current = false; if (e.button === 0 && !(e.pointerType === 'touch' && e.clientX < 24)) from.current = { x: e.clientX, y: e.clientY, on: false } }}
        onPointerMove={(e) => {
          const f = from.current; if (!f) return
          const x = e.clientX - f.x, y = Math.abs(e.clientY - f.y)
          if (!f.on) { if (y > 12 || x < -12) { from.current = undefined; return } if (x < 14 || x < y * 2) return; f.on = true; swiped.current = true; box.current!.setPointerCapture(e.pointerId) }
          slide(Math.max(0, x)); setFar(x > box.current!.offsetWidth * 0.45)
        }}
        onPointerUp={end} onPointerCancel={end} onDragStart={(e) => e.preventDefault()} onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false } }}>{children}</div>
    </div>
  )
}

// quiet: der Name steht schon daneben, Vorlesen würde ihn doppelt sagen
export function Avatar({ who, size = 32, quiet = false }: { who?: Member | undefined; size?: number; quiet?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (who?.photo && !broken) return <img src={who.photo} alt={quiet ? '' : who.name} width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  return <span {...(quiet ? { 'aria-hidden': true } : { role: 'img', 'aria-label': who?.name ?? 'Unbekannt' })} className="grid shrink-0 place-items-center rounded-full bg-plate font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.42 }}>{who?.name[0] ?? '?'}</span>
}

// Blatt von unten. tall: volle Höhe
export function Sheet({ label, title, onClose, children, footer, actions, tall = false }: { label: string; title?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; actions?: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), from = useRef<number>(undefined), scroll = useRef<HTMLDivElement>(null)
  useEffect(() => { const box = ref.current; box?.showModal(); (box?.querySelector<HTMLElement>('[data-first]') ?? box)?.focus() }, []) // data-first: hier steht der Cursor gleich drin
  const close = () => ref.current?.close()
  // nach unten wischen schließt
  const move = (y: number) => { if (from.current !== undefined && ref.current) ref.current.style.translate = `0 ${Math.max(0, y - from.current)}px` }
  const end = (y: number) => { if (from.current === undefined || !ref.current) return; const far = y - from.current > 90; from.current = undefined; ref.current.style.translate = ''; if (far) close() }
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={label} onClose={(e) => { if (e.target === e.currentTarget) onClose() }} onClick={(e) => { if (e.target === ref.current) close() }}
      onTouchStart={(e) => { e.stopPropagation(); if ((scroll.current?.scrollTop ?? 0) <= 0 && !(e.target as Element).closest('input, textarea, select, [data-drag]')) from.current = e.touches[0]!.clientY }} onTouchMove={(e) => { e.stopPropagation(); move(e.touches[0]!.clientY) }} onTouchEnd={(e) => { e.stopPropagation(); end(e.changedTouches[0]!.clientY) }}>
      <div className={`flex flex-col ${tall ? 'h-[94dvh]' : 'max-h-[94dvh]'}`}>
        <span className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line" aria-hidden="true" />
        <div className="relative flex items-start gap-1 pt-1 pr-2 pb-1.5 pl-5">
          <div className="min-w-0 flex-1 self-center py-1 text-xl leading-tight font-bold">{title ?? label}</div>{actions}<IconButton name="x" label="Schließen" onClick={close} />
        </div>
        <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
        <ToastView />
        {footer && <div className="border-t border-line px-5 pt-2 pb-[max(.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </dialog>
  )
}

// Fehler in Worten. Technisches Englisch hilft niemandem, es steht in der Konsole
export const reason = (error: unknown): string => { if (error instanceof Error && !(error instanceof TypeError)) return error.message; console.error(error); return 'Das hat nicht geklappt. Bist du online?' }

// ── Meldung: was passiert ist und „Zurück“ ──────────────────────────────────
export interface Toast { text: string; undo?: () => void | Promise<void>; tone?: 'bad' }
const ToastContext = createContext<(t?: Toast) => void>(() => {})
const ToastValue = createContext<Toast | undefined>(undefined)
export const useToast = () => useContext(ToastContext)
function ToastView() {
  const toast = useContext(ToastValue), show = useToast()
  const back = async () => { const { undo } = toast!; show(); try { await undo!() } catch (e) { show({ text: reason(e), tone: 'bad' }) } }
  return (
    <div aria-live="polite" className="px-4">
      {toast && <div className={`pop pointer-events-auto mx-auto mb-3 flex w-fit max-w-full items-center gap-1 rounded-xl pl-3.5 text-sm text-white shadow-lg ${toast.undo ? 'pr-1' : 'pr-4'} ${toast.tone === 'bad' ? 'bg-[#b3261e]' : 'bg-[#14241b] dark-line'}`}>
        <span className="clamp py-2 leading-tight">{toast.text}</span>
        {toast.undo && <button className={`min-h-11 shrink-0 px-3 font-bold ${toast.tone === 'bad' ? 'text-white underline underline-offset-4' : 'text-[#7fd6a6]'}`} onClick={() => void back()}>Zurück</button>}
      </div>}
    </div>
  )
}
export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [show] = useState(() => (t?: Toast) => { clearTimeout(timer.current); setToast(t); if (t) timer.current = setTimeout(() => setToast(undefined), t.undo || t.tone ? 8000 : 3500) })
  return (
    <ToastContext value={show}>
      <ToastValue value={toast}>
        {children}
        <div className="fix pointer-events-none bottom-[calc(124px+env(safe-area-inset-bottom))] z-50"><ToastView /></div>
      </ToastValue>
    </ToastContext>
  )
}

// Kurz antippen oder lange drücken. Rechtsklick und Menütaste zählen als lange
export function usePress(onTap: () => void, onLong: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), long = useRef(false), at = useRef([0, 0])
  const stop = () => clearTimeout(timer.current), fire = () => { stop(); if (!long.current) { long.current = true; onLong() } }
  return {
    onPointerDown: (e: React.PointerEvent) => { long.current = false; at.current = [e.clientX, e.clientY]; stop(); if (e.button === 0) timer.current = setTimeout(fire, 450) },
    onPointerMove: (e: React.PointerEvent) => { if (Math.hypot(e.clientX - at.current[0]!, e.clientY - at.current[1]!) > 10) stop() },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); fire() },
    onClick: (e: React.MouseEvent) => { if (e.detail === 0 || !long.current) onTap() }, // detail 0: mit der Tastatur
  }
}

// Zahl mit minus und plus
export const Stepper = ({ value, onChange, label, min = 1, max = 99 }: { value: number; onChange: (n: number) => void; label: string; min?: number; max?: number }) => (
  <div className="flex items-center" role="group" aria-label={label}>
    <IconButton name="minus" label={`${label}: weniger`} size={20} soft className="text-blue" onClick={() => onChange(Math.max(min, value - 1))} />
    <span className="min-w-8 text-center font-semibold tabular-nums">{value}</span>
    <IconButton name="plus" label={`${label}: mehr`} size={20} soft className="text-blue" onClick={() => onChange(Math.min(max, value + 1))} />
  </div>
)
export const Switch = ({ on, onChange, label, disabled = false }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) => <input type="checkbox" role="switch" className="switch" aria-label={label} checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
export const Heading = ({ children }: { children: ReactNode }) => <h2 className="m-0 pt-7 pb-1.5 text-lg font-bold">{children}</h2>
export const Empty = ({ text }: { text: string }) => <p className="m-0 py-10 text-center text-mute">{text}</p>
// Ohne HTTPS (Vorschau im WLAN) fehlt navigator.clipboard, dann der alte Weg. Das Feld muss im offenen Blatt liegen, sonst bekommt es keinen Cursor
export const copy = async (text: string) => {
  try { await navigator.clipboard.writeText(text); return true } catch { /* anders versuchen */ }
  const field = document.createElement('textarea'), focus = document.activeElement as HTMLElement | null
  field.value = text; field.readOnly = true; field.style.cssText = 'position:fixed;top:0;opacity:0'
  ;([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).appendChild(field)
  field.focus({ preventScroll: true }); field.setSelectionRange(0, text.length)
  try { return document.execCommand('copy') } catch { return false } finally { field.remove(); focus?.focus({ preventScroll: true }) }
}
