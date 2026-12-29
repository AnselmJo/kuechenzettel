// Die Bereiche der App. Ein neuer Bereich ist ein Eintrag hier (docs/erweitern.md):
// Die Leiste unten entsteht daraus, ab dem fünften stehen sie in den Einstellungen unter „Mehr“.
import type { ComponentType } from 'react'
import type { Settings } from './store.ts'
import type { Go, Tab } from './go.ts'
import { Alt } from './alt.tsx'
import { Pantry } from './Pantry.tsx'
import { Recipes } from './Recipes.tsx'
import { Shopping } from './Shopping.tsx'
import type { SymbolName } from './symbols.ts'
import { Week } from './Week.tsx'

export interface Bereich { id: Tab; name: string; icon: SymbolName; page: ComponentType<{ go: Go }>; setting?: keyof Settings } // setting: Schalter, der ihn ausblendet
export const BEREICHE: Bereich[] = [
  { id: 'week', name: 'Woche', icon: 'calendar-blank', page: Alt(Week) },
  { id: 'recipes', name: 'Rezepte', icon: 'cooking-pot', page: Alt(Recipes) },
  { id: 'shopping', name: 'Einkauf', icon: 'shopping-cart-simple', page: Alt(Shopping) },
  { id: 'pantry', name: 'Vorrat', icon: 'package', page: Alt(Pantry), setting: 'pantry' },
]
export const shown = (settings: Settings) => BEREICHE.filter((b) => !b.setting || settings[b.setting])
