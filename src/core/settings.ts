// Alle Einstellungen an einer Stelle. Eine neue Einstellung ist eine Zeile hier:
// Oberfläche, Startwert und Prüfung auf dem Server ergeben sich daraus.
export type Group = 'wir' | 'essen' | 'einkauf' | 'vorrat' | 'aussehen'
interface Base { group: Group; label: string; hint?: string; hidden?: true } // hidden: hat eine eigene Maske
export type Setting =
  | (Base & { kind: 'switch'; fallback: boolean })
  | (Base & { kind: 'number'; fallback: number; min: number; max: number })
  | (Base & { kind: 'choice'; fallback: string; options: readonly string[] })
  | (Base & { kind: 'text'; fallback: string })
  | (Base & { kind: 'words'; fallback: string[] })
  | (Base & { kind: 'map'; fallback: Record<string, string>; each?: true }) // each: jeder Eintrag ist ein eigenes Feld („have:Zwiebeln“). Ändern zwei Handys zugleich, bleibt beides, und „Zurück“ trifft nur den einen

// Gilt für den ganzen Haushalt, liegt im Datensatz setting/app
export const HOUSEHOLD_SETTINGS = {
  name: { group: 'wir', kind: 'text', label: 'Name des Haushalts', fallback: 'Zuhause' },
  diet: { group: 'essen', kind: 'choice', label: 'Ernährung', hint: 'Steht in den KI-Anweisungen und warnt bei neuen Rezepten', options: ['alles', 'vegetarisch', 'vegan'], fallback: 'alles' },
  servings: { group: 'essen', kind: 'number', label: 'Übliche Portionen', min: 1, max: 20, fallback: 4 },
  weekStart: { group: 'essen', kind: 'choice', label: 'Woche beginnt', options: ['heute', 'montag'], fallback: 'heute' },
  season: { group: 'essen', kind: 'switch', label: 'Saison anzeigen', fallback: true },
  suggest: { group: 'essen', kind: 'switch', label: 'Gerichte vorschlagen', hint: 'Bei den Ideen, passend zu euren Rezepten und zur Jahreszeit', fallback: true },
  noIdeas: { group: 'essen', kind: 'words', label: 'Nicht mehr vorschlagen', hidden: true, fallback: [] },
  lists: { group: 'einkauf', kind: 'words', label: 'Reihenfolge der Listen', hidden: true, fallback: [] },
  hiddenLists: { group: 'einkauf', kind: 'words', label: 'Ausgeblendete Listen', hidden: true, fallback: [] },
  main: { group: 'einkauf', kind: 'text', label: 'Hauptliste', hidden: true, fallback: '' },
  assign: { group: 'einkauf', kind: 'map', label: 'Artikel mit fester Liste', hidden: true, fallback: {} },
  marks: { group: 'einkauf', kind: 'map', label: 'Artikel mit fester Markierung', hidden: true, fallback: {} },
  have: { group: 'einkauf', kind: 'map', label: 'Haben wir noch', hidden: true, each: true, fallback: {} }, // Artikel: bis zu diesem Tag, siehe demand.ts
  stored: { group: 'vorrat', kind: 'map', label: 'Nach dem Einkauf beantwortet', hidden: true, each: true, fallback: {} }, // siehe restock in pantry.ts
  showDishes: { group: 'einkauf', kind: 'switch', label: 'Gericht im Untertitel', hint: '400 ml · Lasagne', fallback: true },
  staples: { group: 'einkauf', kind: 'words', label: 'Nie einkaufen', fallback: ['Salz', 'Pfeffer', 'Zucker', 'Öl', 'Olivenöl', 'Essig', 'Wasser', 'Mehl', 'Zimt', 'Muskat', 'Currypulver', 'Paprikapulver'] },
  pantry: { group: 'vorrat', kind: 'switch', label: 'Vorräte nutzen', fallback: true },
  expiryDays: { group: 'vorrat', kind: 'number', label: 'Ablauf anzeigen', hint: 'Tage vorher', min: 1, max: 30, fallback: 3 },
} as const satisfies Record<string, Setting>

// Gilt nur für dieses Handy, bleibt auf dem Gerät
export const DEVICE_SETTINGS = {
  size: { group: 'aussehen', kind: 'choice', label: 'Schrift', options: ['normal', 'groß', 'sehr groß'], fallback: 'normal' },
  theme: { group: 'aussehen', kind: 'choice', label: 'Aussehen', options: ['automatisch', 'hell', 'dunkel'], fallback: 'automatisch' },
  start: { group: 'aussehen', kind: 'choice', label: 'Startseite', options: ['woche', 'einkauf'], fallback: 'woche' },
  symbols: { group: 'vorrat', kind: 'switch', label: 'Bilder und Symbole zeigen', fallback: true },
  shopView: { group: 'einkauf', kind: 'choice', label: 'Einkaufsliste als', options: ['kacheln', 'zeilen'], fallback: 'kacheln' },
} as const satisfies Record<string, Setting>

type Wide<T> = T extends boolean ? boolean : T extends number ? number : T extends string ? string : T extends readonly string[] ? string[] : Record<string, string>
export type Values<T extends Record<string, Setting>> = { -readonly [K in keyof T]: Wide<T[K]['fallback']> }
export type HouseholdSettings = Values<typeof HOUSEHOLD_SETTINGS>
export type DeviceSettings = Values<typeof DEVICE_SETTINGS>

export const withDefaults = <T extends Record<string, Setting>>(schema: T, stored: Record<string, unknown> = {}): Values<T> =>
  Object.fromEntries(Object.entries(schema).map(([key, s]) => [key, isEach(s) ? entriesOf(key, stored) : valid(s, stored[key]) ? stored[key] : s.fallback])) as Values<T>

const isEach = (s: Setting) => s.kind === 'map' && s.each === true
const entriesOf = (map: string, stored: Record<string, unknown>) => Object.fromEntries(Object.entries(stored).filter(([key, v]) => key.startsWith(`${map}:`) && typeof v === 'string').map(([key, v]) => [key.slice(map.length + 1), v]))
// Prüfung für ein einzelnes Feld „have:Zwiebeln“
export const eachField = (schema: Record<string, Setting>, field: string): ((v: unknown) => boolean) | undefined => {
  const at = field.indexOf(':'), map = field.slice(0, at), s = at > 0 && Object.hasOwn(schema, map) ? schema[map] : undefined
  return s && isEach(s) && field.length > at + 1 && field.length <= at + 81 ? (v) => typeof v === 'string' && v.length <= 80 : undefined
}
// Änderung an so einer Karte, null heißt vergessen
export const eachPatch = (map: 'have' | 'stored', changes: Record<string, string | null>) => Object.fromEntries(Object.entries(changes).map(([key, v]) => [`${map}:${key}`, v]))

export function valid(s: Setting, v: unknown): boolean {
  switch (s.kind) {
    case 'switch': return typeof v === 'boolean'
    case 'number': return typeof v === 'number' && Number.isFinite(v) && v >= s.min && v <= s.max
    case 'choice': return typeof v === 'string' && s.options.includes(v)
    case 'text': return typeof v === 'string' && v.length <= 80
    case 'words': return Array.isArray(v) && v.length <= 200 && v.every((x) => typeof x === 'string' && x.length <= 80)
    case 'map': return !s.each && typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length <= 500 && Object.entries(v).every(([k, x]) => k.length <= 80 && typeof x === 'string' && x.length <= 80)
  }
}
