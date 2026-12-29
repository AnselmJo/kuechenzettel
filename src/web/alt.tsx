import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Member } from '../core/sync.ts'
import { Pic } from './food.tsx'
import { SYMBOLS, SYMBOLS_FILLED, type SymbolName } from './symbols.ts'

export const Icon = ({ name, size = 24, fill = false, className = '' }: { name: SymbolName; size?: number; fill?: boolean; className?: string }) => (
  <svg className={`shrink-0 ${className}`} width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: (fill ? SYMBOLS_FILLED : SYMBOLS)[name] }} />
)
// Knopf nur aus Symbol. label wird vorgelesen und erscheint beim langen Drücken
export const IconButton = ({ name, label, onClick, fill, soft, className = '', size = 24, pressed }: { name: SymbolName; label: string; onClick: () => void; fill?: boolean; soft?: boolean; className?: string; size?: number; pressed?: boolean }) => (
  <button type="button" className={`icon ${soft ? 'icon-soft' : ''} ${className}`} aria-label={label} title={label} aria-pressed={pressed} onClick={(e) => { e.stopPropagation(); onClick() }}><Icon name={name} size={size} fill={Boolean(fill)} /></button>
)

// Personen erkennt man am Profilbild aus Bring!, Namen gibt es erst in den Details
export function Avatar({ who, size = 32, ring = false }: { who?: Member | undefined; size?: number; ring?: boolean }) {
  const [broken, setBroken] = useState(false)
  const box = `shrink-0 rounded-full ${ring ? 'ring-3 ring-bg' : ''}`
  if (who?.photo && !broken) return <img src={who.photo} alt={who.name} width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${box} object-cover`} style={{ width: size, height: size }} />
  return <span role="img" aria-label={who?.name ?? 'Unbekannt'} className={`${box} grid place-items-center bg-plate font-bold text-white`} style={{ width: size, height: size, fontSize: size * 0.42 }}>{who?.name[0] ?? '?'}</span>
}

export function Sheet({ label, title, onClose, children, footer, actions, bare = false }: { label: string; title?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; actions?: ReactNode; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), from = useRef<number>(undefined), scroll = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.showModal(); ref.current?.focus() }, [])
  const close = () => ref.current?.close()
  // nach unten wischen schließt
  const move = (y: number) => { if (from.current !== undefined && ref.current) ref.current.style.translate = `0 ${Math.max(0, y - from.current)}px` }
  const end = (y: number) => { if (from.current === undefined || !ref.current) return; const far = y - from.current > 90; from.current = undefined; ref.current.style.translate = ''; if (far) close() }
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={label} onClose={(e) => { if (e.target === e.currentTarget) onClose() }} onClick={(e) => { if (e.target === ref.current) close() }}
      onTouchStart={(e) => { e.stopPropagation(); if ((scroll.current?.scrollTop ?? 0) <= 0) from.current = e.touches[0]!.clientY }} onTouchMove={(e) => { e.stopPropagation(); move(e.touches[0]!.clientY) }} onTouchEnd={(e) => { e.stopPropagation(); end(e.changedTouches[0]!.clientY) }}>
      <div className="flex max-h-[94dvh] flex-col">
        <div className={`flex items-center gap-1 pt-3 pr-3 pl-5 ${bare ? 'absolute inset-x-0 top-0 z-10' : 'pb-2'}`}>
          <div className="min-w-0 flex-1 text-xl leading-tight font-bold">{title}</div>{actions}<IconButton name="x" label="Schließen" soft onClick={close} />
        </div>
        <div ref={scroll} className={`min-h-0 flex-1 overflow-y-auto pb-6 ${bare ? '' : 'px-5'}`}>{children}</div>
        <ToastView />
        {footer && <div className="px-5 pt-2 pb-5">{footer}</div>}
      </div>
    </dialog>
  )
}

// ── Meldung: Bilder statt Sätze, dazu ein Pfeil zurück ──────────────────────
export interface Toast { text?: string; icon?: SymbolName; items?: string[]; undo?: () => void; tone?: 'bad' }
const ToastContext = createContext<(t?: Toast) => void>(() => {})
const ToastValue = createContext<Toast | undefined>(undefined)
export const useToast = () => useContext(ToastContext)
function ToastView() {
  const toast = useContext(ToastValue), show = useToast(), items = toast?.items ?? []
  return (
    <div aria-live="polite" className="px-4">
      {toast && <div className={`pop pointer-events-auto mx-auto mb-3 flex w-fit max-w-full items-center gap-2 rounded-full py-1.5 pr-2 pl-4 font-semibold text-white shadow-lg ${toast.tone === 'bad' ? 'bg-[#b3261e]' : 'bg-[#14241b]'}`}>
        <Icon name={toast.icon ?? 'check'} size={20} />
        {items.length > 0 && <span className="flex items-center gap-1">{items.slice(0, 5).map((i) => <Pic key={i} name={i} size={24} />)}{items.length > 5 && <span className="pl-1">+{items.length - 5}</span>}</span>}
        {toast.text && <span className="py-2 pr-2 leading-tight">{toast.text}</span>}
        {toast.undo && <button className="icon bg-white/15" aria-label="Rückgängig" onClick={() => { toast.undo!(); show() }}><Icon name="arrow-u-up-left" size={22} /></button>}
      </div>}
    </div>
  )
}
export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [show] = useState(() => (t?: Toast) => { clearTimeout(timer.current); setToast(t); if (t) timer.current = setTimeout(() => setToast(undefined), t.undo ? 8000 : 3500) })
  return (
    <ToastContext value={show}>
      <ToastValue value={toast}>
        {children}
        <div className="fix pointer-events-none bottom-40 z-50"><ToastView /></div>
      </ToastValue>
    </ToastContext>
  )
}

export const Stepper = ({ value, onChange, label, icon }: { value: number; onChange: (n: number) => void; label: string; icon?: SymbolName }) => (
  <div className="flex items-center rounded-full bg-soft" role="group" aria-label={label}>
    <IconButton name="minus" label="weniger" size={18} onClick={() => onChange(Math.max(1, value - 1))} />
    <span className="flex min-w-9 items-center justify-center gap-1 font-bold tabular-nums">{icon && <Icon name={icon} size={18} />}{value}</span>
    <IconButton name="plus" label="mehr" size={18} onClick={() => onChange(value + 1)} />
  </div>
)

// Ring um ein Bild: Füllstand
export const Ring = ({ value, tone, size = 60, children }: { value: number; tone: string; size?: number; children: ReactNode }) => {
  const r = size / 2 - 2.5, around = 2 * Math.PI * r
  return <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}><svg className="absolute inset-0 -rotate-90" width={size} height={size} aria-hidden="true"><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="4" /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${around * value} ${around}`} /></svg>{children}</span>
}
export const Empty = ({ icon, text }: { icon: SymbolName; text: string }) => <div className="grid justify-items-center gap-2 py-10 text-center text-mute"><Icon name={icon} size={44} /><p className="m-0 max-w-64">{text}</p></div>
export const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); return true } catch { return false } }

// ── Übergang: hält die noch nicht umgebauten Seiten am Laufen, fällt mit Aufgabe 1.10 weg ──
import type { ComponentType } from 'react'
import type { Go as NewGo, Tab } from './go.ts'
export type { Tab }
export interface Go { tab: (t: Tab) => void; recipe: (id: string) => void; paste: (text?: string) => void; season: () => void; history: () => void; home: () => void }
export const oldGo = (go: NewGo): Go => ({ tab: go.tab, recipe: (recipe) => go.dish({ recipe }), paste: go.paste, season: () => go.open('season'), history: () => go.open('history'), home: () => go.open('settings') })
export const Alt = (Page: ComponentType<{ go: Go }>) => ({ go }: { go: NewGo }) => <Page go={oldGo(go)} />
export const Bar = ({ children }: { go: Go; children: ReactNode }) => <div className="flex min-h-15 items-center justify-center gap-2 px-4">{children}</div>
