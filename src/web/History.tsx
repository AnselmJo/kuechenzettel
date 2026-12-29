// Verlauf: ein Rutsch, ein Eintrag. Wer (Bild), was (Bilder), wann. Tippen zeigt die Namen.
import { useEffect, useState } from 'react'
import type { Area, Bundle } from '../core/bundles.ts'
import { Pic, Plate } from './food.tsx'
import { store as shared, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { Avatar, Empty, Icon, IconButton, Sheet } from './alt.tsx'

const AREA: Record<Area, [SymbolName, string]> = { bring: ['shopping-cart-simple', 'Einkauf'], plan: ['calendar-blank', 'Woche'], recipe: ['cooking-pot', 'Rezepte'], pantry: ['package', 'Vorräte'], other: ['gear-six', 'Haushalt'] }
const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? 'jetzt' : m < 60 ? `${m} Min.` : m < 1440 ? `${Math.round(m / 60)} Std.` : m < 2880 ? 'gestern' : `${Math.round(m / 1440)} Tage` }

export function History({ onClose }: { onClose: () => void }) {
  const store = useStore(), [open, setOpen] = useState<number>()
  useEffect(() => () => { shared.seen = shared.history[0]?.seq ?? 0; shared.changed() }, []) // beim Schließen gilt alles als gesehen
  const thing = (b: Bundle, name: string, size: number) => (b.area === 'plan' || b.area === 'recipe' ? <Plate title={name} recipe={store.recipes.find((r) => r.title === name)} size={size} /> : <Pic name={name} size={size} />)
  return (
    <Sheet label="Verlauf" title={<Icon name="clock-counter-clockwise" size={28} />} onClose={onClose}>
      {store.bundles.map((b) => (
        <section key={b.key} className={`border-b border-line py-3 ${b.undone ? 'off' : ''}`}>
          <div className="flex items-center gap-3">
            <button className="flex min-h-13 min-w-0 flex-1 items-center gap-3" aria-expanded={open === b.key} aria-label={`${store.member(b.by)?.name}: ${b.items.join(', ')}`} onClick={() => setOpen(open === b.key ? undefined : b.key)}>
              <span className="relative"><Avatar who={store.member(b.by)} size={44} /><span className="absolute -right-1 -bottom-1 grid size-5.5 place-items-center rounded-full bg-bg text-blue"><Icon name={AREA[b.area][0]} size={16} fill /></span></span>
              <span className="flex min-w-0 flex-1 items-center gap-1">{b.items.slice(0, 4).map((i) => <span key={i}>{thing(b, i, 34)}</span>)}{b.items.length > 4 && <b className="pl-1 text-mute">+{b.items.length - 4}</b>}{!b.items.length && <span className="font-medium">{b.rows[0]!.label}</span>}</span>
              <span className="shrink-0 text-sm text-mute">{ago(b.at)}</span>
            </button>
            {b.canUndo && !b.undone && <IconButton name="arrow-u-up-left" label="Rückgängig" soft onClick={() => b.rows.filter((r) => r.canUndo).forEach((r) => store.undo(r.seq))} />}
          </div>
          {open === b.key && <div className="pt-3"><p className="mt-0 mb-2 text-mute">{store.member(b.by)?.name}, {AREA[b.area][1]}</p><div className="tiles">{b.items.map((i) => <div key={i} className="tile">{thing(b, i, 48)}<span className="name clamp">{i}</span></div>)}</div></div>}
        </section>
      ))}
      {!store.bundles.length && <Empty icon="clock-counter-clockwise" text="Noch nichts passiert." />}
    </Sheet>
  )
}
