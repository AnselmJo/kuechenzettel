// Gänge: ein Tag kann beliebig viele Gerichte haben.
export type Course = 'breakfast' | 'starter' | 'main' | 'side' | 'dessert'
export const COURSES: { id: Course; name: string }[] = [
  { id: 'breakfast', name: 'Frühstück' }, { id: 'starter', name: 'Vorspeise' }, { id: 'main', name: 'Hauptgericht' }, { id: 'side', name: 'Beilage' }, { id: 'dessert', name: 'Nachspeise' },
]
const WORDS: [Course, RegExp][] = [
  ['breakfast', /früh(?:stück|er)|porridge|müsli|granola|brunch/i],
  ['dessert', /nach(?:speise|tisch)|dessert|(?<!pfann|reibe|zwiebel|flamm|fisch|kartoffel)kuchen|torte|(?<!\p{L})eis(?:creme)?(?!\p{L})|pudding|mousse|tiramisu|crumble|muffins?|kekse|plätzchen|süßspeise/iu],
  ['starter', /vorspeise|antipasti|carpaccio|bruschetta/i],
  ['side', /beilage|(?<!\p{L})brot(?!\p{L})|(?<!\p{L})dip(?!\p{L})|püree/iu],
]
const LABEL = /^(frühstück|vorspeise|starter|haupt(?:gericht|speise|gang)|beilage|nach(?:speise|tisch)|dessert)\s*[:–-]\s*/i

export const order = (course?: Course) => COURSES.findIndex((c) => c.id === (course ?? 'main'))
export const courseName = (course?: Course) => COURSES[order(course)]!.name

// "Vorspeise: Kürbissuppe" im Text
export function readCourse(text: string): { course?: Course; rest: string } {
  const hit = LABEL.exec(text)
  if (!hit) return { rest: text }
  const w = hit[1]!.toLowerCase()
  return { course: w.startsWith('haupt') ? 'main' : w === 'starter' ? 'starter' : WORDS.find(([, re]) => re.test(w))![0], rest: text.slice(hit[0].length) }
}

// Vorschlag beim Einplanen: erst was der Name verrät, sonst Hauptgericht, sonst Beilage
export function guessCourse(title: string, tags: string[] = [], taken: (Course | undefined)[] = []): Course {
  const hit = WORDS.find(([, re]) => re.test(`${title} ${tags.join(' ')}`))
  if (hit) return hit[0]
  if (!taken.some((c) => (c ?? 'main') === 'main')) return 'main'
  return /suppe|salat/i.test(title) && !taken.includes('starter') ? 'starter' : 'side'
}
