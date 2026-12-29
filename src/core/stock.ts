// Vorräte haben immer eine Menge, je Produkt in seiner üblichen Einheit.
import { nameKey } from './names.ts'
import type { Amount, PantryItem } from './types.ts'
import { formatAmount, makeAmount, sameKind } from './units.ts'

export interface Standard { unit: string; step: number; pack: number } // Schritt für plus und minus, übliche Packung

// Erster Treffer gilt. Einheit leer = Stück
const RULES: [RegExp, Standard][] = [
  [/kokosmilch|thunfisch|kidneybohn|kichererbs|dose|pelati|passierte|passata/i, { unit: 'Dose', step: 1, pack: 1 }],
  [/klopapier|toilettenpapier|küchenrolle/i, { unit: 'Rolle', step: 1, pack: 10 }],
  [/marmelade|konfitüre|honig|senf|pesto|apfelmus|gewürzgurk|oliven$/i, { unit: 'Glas', step: 1, pack: 1 }],
  [/pulver|zimt|kümmel|oregano|pfeffer|muskat|kurkuma|gewürz|backpulver|vanillezucker|hefe/i, { unit: 'Pck.', step: 1, pack: 1 }],
  [/tomatenmark/i, { unit: 'Tube', step: 1, pack: 1 }],
  [/buttermilch|milch|saft|wasser|limo|cola|bier/i, { unit: 'ml', step: 500, pack: 1000 }],
  [/sahne|rahm|schmand|crème|creme/i, { unit: 'ml', step: 100, pack: 200 }],
  [/öl$|öl\b|essig|sojasauce/i, { unit: 'ml', step: 250, pack: 750 }],
  [/brühe|fond/i, { unit: 'g', step: 50, pack: 100 }],
  [/mehl|zucker|salz|reis|grieß|polenta|couscous|bulgur|quinoa/i, { unit: 'g', step: 250, pack: 1000 }],
  [/nudel|spaghetti|penne|pasta|lasagneplatt|linsen|haferflock|müsli|joghurt|quark|kaffee|erdnüss|nüsse|mandel|bohnen/i, { unit: 'g', step: 250, pack: 500 }],
  [/kartoffel|möhre|karotte|äpfel|fleisch|hähnchen|hack|fisch|lachs|erbsen|spinat|beeren/i, { unit: 'g', step: 250, pack: 500 }],
  [/butter|käse|parmesan|feta|mozzarella|speck|schinken|wurst|schokolade|kakao|rosinen|tofu/i, { unit: 'g', step: 50, pack: 200 }],
  [/eier|^ei$/i, { unit: '', step: 1, pack: 10 }],
]
export const standard = (name: string): Standard => RULES.find(([re]) => re.test(name) || re.test(nameKey(name)))?.[1] ?? { unit: '', step: 1, pack: 1 }
export const onePack = (name: string): Amount => { const s = standard(name); return makeAmount(s.pack, s.unit)! }

export const stateOf = (amount?: Amount, minimum?: Amount): PantryItem['state'] => (!amount || amount.value <= 0 ? 'out' : minimum && sameKind(amount, minimum) && amount.value < minimum.value ? 'low' : 'have')

// Plus oder minus einen Schritt, in der Einheit, in der es schon liegt. Rundet auf ganze Schritte.
export function step(item: Pick<PantryItem, 'name' | 'amount' | 'minimum'>, direction: 1 | -1): { amount: Amount | null; state: PantryItem['state'] } {
  const s = standard(item.name), unit = item.amount ?? onePack(item.name)
  const size = sameKind(unit, onePack(item.name)) ? s.step : unit.dimension === 'mass' || unit.dimension === 'volume' ? 100 : 1
  const now = item.amount?.value ?? 0
  const value = direction > 0 ? (Math.floor(now / size + 1e-9) + 1) * size : Math.max(0, (Math.ceil(now / size - 1e-9) - 1) * size)
  const amount = value > 0 ? { ...unit, value } : null
  return { amount, state: stateOf(amount ?? undefined, item.minimum) }
}
export const showStock = (item: Pick<PantryItem, 'name' | 'amount'>): string => formatAmount(item.amount ?? { ...onePack(item.name), value: 0 })
// 0 bis 1 für den Ring: voll ist der Mindestbestand, sonst eine Packung
export const level = (item: Pick<PantryItem, 'name' | 'amount' | 'minimum'>): number => {
  const full = item.minimum ?? onePack(item.name)
  return !item.amount ? 0 : sameKind(item.amount, full) ? Math.min(1, item.amount.value / full.value) : 1
}

// Rezept sagt "5 Äpfel", im Vorrat liegt 1 kg: mit üblichen Gewichten vergleichbar machen (Gramm oder ml je Einheit)
const WEIGHTS: [RegExp, string, number][] = [
  [/äpfel|apfel|birne/i, '', 180], [/kürbis/i, '', 1200], [/zwiebel|möhre|karotte/i, '', 80], [/süßkartoffel/i, '', 250], [/kartoffel/i, '', 100], [/zitrone|limette|tomate/i, '', 100], [/paprika/i, '', 160], [/gurke/i, '', 400], [/zucchini|aubergine/i, '', 250], [/banane/i, '', 130],
  [/kokosmilch|tomate|pelati|bohne|kichererbs|mais/i, 'Dose', 400], [/tomatenmark/i, 'Tube', 200], [/senf|honig|marmelade|pesto|apfelmus/i, 'Glas', 250], [/butter/i, 'Pck.', 250],
]
export function convert(name: string, from: Amount, to: Amount): Amount | undefined {
  if (sameKind(from, to)) return from
  if (to.spoon) return { ...to, value: Number.MAX_SAFE_INTEGER } // ein paar Löffel gehen von jedem Vorrat
  const heavy = (a: Amount) => a.dimension === 'mass' || a.dimension === 'volume'
  const each = (a: Amount) => WEIGHTS.find(([re, unit]) => unit === a.unit && re.test(name))?.[2]
  if (heavy(to) && !heavy(from)) { const g = each(from); return g ? { ...to, value: from.value * g } : undefined }
  if (heavy(from) && !heavy(to)) { const g = each(to); return g ? { ...to, value: Math.floor(from.value / g) } : undefined }
  return undefined
}
