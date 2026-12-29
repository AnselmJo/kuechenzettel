// Bilder: jedes Lebensmittel hat eins, jedes Gericht bekommt daraus seinen Teller.
import { nameKey } from '../core/names.ts'
import type { Recipe } from '../core/types.ts'
import { FLUENT } from './pictures-fluent.ts'
import { OWN } from './pictures-own.ts'

const ALL: Record<string, string> = { ...FLUENT, ...OWN }

// Genauer Name zuerst, danach Wortteile von oben nach unten
const EXACT = new Map(Object.entries({
  'Äpfel': 'red-apple', Birnen: 'pear', Trauben: 'grapes', Kirschen: 'cherries', Erdbeeren: 'strawberry', Heidelbeeren: 'blueberries', Pfirsiche: 'peach', Aprikosen: 'aprikose', Pflaumen: 'pflaume', Zwetschgen: 'pflaume', Mirabellen: 'mirabelle', Quitten: 'quitte', Himbeeren: 'himbeere', Brombeeren: 'brombeere', Johannisbeeren: 'johannisbeere', Stachelbeeren: 'stachelbeere',
  Eier: 'egg', Reis: 'cooked-rice', Eis: 'ice-cream', Tee: 'hot-beverage', Lauch: 'lauch', Mais: 'ear-of-corn', Fisch: 'fish', Salz: 'salt', Salat: 'leafy-green',
}).map(([n, pic]) => [nameKey(n), pic]))
const PARTS: [RegExp, string][] = ([
  ['kokosmilch', 'kokosmilch'], ['kokos', 'coconut'], ['dosentomat|pelati|stückige tomat|passata|passierte', 'dosentomaten'], ['tomatenmark', 'tomatenmark'], ['ketchup|sojasauce|sauce|soße', 'sauce'], ['tomat', 'tomato'], ['thunfisch', 'dose'],
  ['süßkartoffel', 'roasted-sweet-potato'], ['kartoffel', 'potato'], ['pfannkuchen', 'pancakes'], ['kuchen|torte', 'shortcake'], ['frühlingszwiebel|lauchzwiebel', 'fruehlingszwiebel'], ['zwiebel|schalotte', 'onion'], ['knoblauch', 'garlic'], ['ingwer|topinambur|kurkuma', 'ginger-root'],
  ['möhre|karotte', 'carrot'], ['petersilienwurzel|wurzelpetersilie', 'petersilienwurzel'], ['pastinake', 'pastinake'], ['schwarzwurzel', 'schwarzwurzel'], ['rote bete|rote beete|randen', 'rotebete'], ['radies|rettich', 'radieschen'], ['steckrübe', 'steckruebe'], ['staudensellerie|stangensellerie', 'staudensellerie'], ['sellerie', 'sellerie'],
  ['rosenkohl', 'rosenkohl'], ['blumenkohl', 'blumenkohl'], ['grünkohl', 'gruenkohl'], ['rotkohl|blaukraut', 'rotkohl'], ['wirsing', 'wirsing'], ['chinakohl|pak choi', 'chinakohl'], ['kohlrabi', 'kohlrabi'], ['weißkohl|spitzkohl|kohl|kraut', 'weisskohl'], ['brokkoli', 'broccoli'],
  ['porree|lauch', 'lauch'], ['spargel', 'spargel'], ['zucchini', 'zucchini'], ['kürbis', 'kuerbis'], ['gurke', 'cucumber'], ['aubergine', 'eggplant'], ['paprikapulver|currypulver|curry|zimt|kümmel|muskat|gewürz|pfeffer|vanill|backpulver|hefe|natron', 'gewuerz'], ['peperoni|chili', 'hot-pepper'], ['paprika', 'bell-pepper'], ['fenchel', 'fenchel'], ['mangold', 'mangold'], ['rhabarber', 'rhabarber'],
  ['feldsalat|spinat', 'feldsalat'], ['bärlauch', 'baerlauch'], ['chicor|endivie', 'chicoree'], ['rucola', 'rucola'], ['salat', 'leafy-green'], ['champignon|pilz', 'brown-mushroom'], ['mais', 'ear-of-corn'], ['erbse', 'pea-pod'], ['grüne bohnen|buschbohnen', 'pea-pod'], ['bohne', 'bohnen'], ['linsen|kichererbs', 'linsen'],
  ['rosmarin|basilikum|petersilie|thymian|kräuter|dill|schnittlauch|minze|koriander|oregano|salbei', 'herb'], ['zitrone', 'lemon'], ['limette', 'lime'], ['orange|mandarine|clementine', 'tangerine'], ['banane', 'banana'], ['ananas', 'pineapple'], ['kiwi', 'kiwi-fruit'], ['avocado', 'avocado'], ['wassermelone', 'watermelon'], ['melone', 'melon'], ['apfelmus', 'apfelmus'], ['apfel|äpfel', 'red-apple'], ['beere', 'himbeere'],
  ['hackfleisch|hack\\b|gehacktes', 'hackfleisch'], ['hähnchen|huhn|poulet|pute|geflügel', 'poultry-leg'], ['speck|schinken|bacon', 'bacon'], ['garnele|shrimp|crevette', 'shrimp'], ['lachs|fisch|forelle', 'fish'], ['fleisch|steak|rind|schwein|wurst|salami', 'cut-of-meat'],
  ['parmesan|mozzarella|gouda|emmentaler|käse', 'cheese-wedge'], ['feta|tofu|schafskäse|halloumi', 'feta'], ['butter', 'butter'], ['joghurt|skyr', 'joghurt'], ['quark|frischkäse|mascarpone', 'quark'], ['sahne|rahm|schmand|crème|creme', 'sahne'], ['milch', 'glass-of-milk'], ['eier|\\bei\\b', 'egg'],
  ['lasagne', 'lasagneplatten'], ['spaghetti|nudel|penne|pasta|tagliatelle', 'spaghetti'], ['reis|risotto', 'cooked-rice'], ['haferflock|müsli|granola', 'haferflocken'], ['mehl|grieß|stärke|semmelbrösel', 'mehl'], ['zucker', 'zucker'], ['toast|brot', 'bread'], ['brötchen|baguette|semmel', 'baguette-bread'], ['croissant', 'croissant'],
  ['oliven$', 'oliven'], ['öl$|öl\\b', 'oel'], ['essig', 'essig'], ['senf', 'senf'], ['brühe|fond', 'bruehe'], ['honig', 'honey-pot'], ['marmelade|konfitüre', 'marmelade'], ['schoko|kakao|nutella', 'chocolate-bar'], ['nüsse|nuss|mandel|rosinen|kerne', 'nuesse'], ['keks', 'cookie'], ['chips|bonbon|gummi', 'candy'],
  ['kaffee|espresso|tee', 'hot-beverage'], ['saft|limo|cola', 'beverage-box'], ['wasser', 'wasser'], ['wein|sekt', 'wine-glass'], ['bier', 'beer-mug'],
  ['klopapier|toilettenpapier|küchenrolle|taschentücher', 'roll-of-paper'], ['zahnpasta', 'zahnpasta'], ['zahnbürste', 'toothbrush'], ['seife|shampoo|duschgel|creme', 'soap'], ['schwamm|schwämme', 'sponge'], ['spülmittel|reiniger|waschmittel|entkalker', 'reiniger'],
] as [string, string][]).map(([re, pic]) => [new RegExp(re, 'i'), pic])

const DISHES: [RegExp, string][] = ([
  ['reste', 'takeout-box'], ['auswärts|freunden|restaurant|eingeladen', 'clinking-glasses'], ['brotzeit|abendbrot|vesper', 'sandwich'], ['kochfrei|lieferdienst|bestellen', 'couch-and-lamp'], ['pizza|flammkuchen', 'pizza'], ['burger', 'hamburger'], ['taco|burrito|wrap', 'taco'], ['sushi', 'sushi'], ['ramen|asia', 'steaming-bowl'], ['falafel', 'falafel'],
  ['pfannkuchen|pancake|crêpe', 'pancakes'], ['waffel', 'waffle'], ['tiramisu|kuchen|torte', 'shortcake'], ['eis\\b|eisbecher', 'ice-cream'], ['pudding|panna|crème', 'custard'], ['müsli|porridge|granola', 'bowl-with-spoon'], ['salat', 'green-salad'], ['suppe|eintopf|gulasch|chili', 'pot-of-food'], ['curry|dal\\b', 'curry-rice'], ['risotto|paella|pfanne|shakshuka', 'shallow-pan-of-food'], ['lasagne', 'lasagneplatten'], ['spaghetti|carbonara|bolognese|nudel|pasta', 'spaghetti'],
] as [string, string][]).map(([re, pic]) => [new RegExp(re, 'i'), pic])

const cache = new Map<string, string | undefined>()
export function picture(name: string): string | undefined {
  if (!cache.has(name)) cache.set(name, EXACT.get(nameKey(name)) ?? PARTS.find(([re]) => re.test(name))?.[1])
  return cache.get(name)
}

const Svg = ({ id, size, className = '' }: { id: string; size: number; className?: string }) => <svg className={`shrink-0 ${className}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ALL[id] ?? '' }} />

// Unbekanntes bekommt seinen Anfangsbuchstaben
export function Pic({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const id = picture(name)
  if (id) return <Svg id={id} size={size} {...(className && { className })} />
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-line font-bold text-ink ${className ?? ''}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>{name.trim()[0]?.toUpperCase()}</span>
}

// ── Teller ──────────────────────────────────────────────────────────────────
const DULL = new Set(['salt', 'gewuerz', 'oel', 'essig', 'zucker', 'mehl', 'bruehe', 'wasser', 'butter', 'tomatenmark', 'senf']) // sagt nichts über das Gericht
const TINTS = ['a', 'b', 'c', 'd', 'e', 'f'] as const
export const tint = (title: string) => `var(--tint-${TINTS[[...title].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7) % TINTS.length]})`

function toppings(title: string, recipe?: Pick<Recipe, 'ingredients'>): string[] {
  const dish = DISHES.find(([re]) => re.test(title))?.[1]
  const all = [...new Set((recipe?.ingredients ?? []).map((i) => picture(i.name)).filter((x): x is string => Boolean(x) && !DULL.has(x!) && x !== dish))]
  const first = picture(title) // "Grünkohl-Eintopf" zeigt Grünkohl
  return [...new Set([dish, first && !DULL.has(first) ? first : undefined, ...all].filter((x): x is string => Boolean(x)))].slice(0, 4)
}

export function Plate({ title, recipe, size = 96 }: { title: string; recipe?: Recipe | undefined; size?: number }) {
  if (recipe?.imageUrl) return <img src={recipe.imageUrl} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  const [big, ...rest] = toppings(title, recipe)
  const small = size < 56 ? [] : rest
  return (
    <span aria-hidden="true" className="relative block shrink-0 rounded-full" style={{ width: size, height: size, background: '#fff', boxShadow: `inset 0 0 0 ${Math.max(1.5, size * 0.022)}px #1f7a4d, inset 0 0 0 ${size * 0.09}px #fff, inset 0 0 0 ${size * 0.1}px #d9e0f0` }}>
      <span className="absolute inset-0 grid place-items-center">{big ? <Svg id={big} size={size * (small.length ? 0.5 : 0.6)} /> : <b style={{ fontSize: size * 0.36, color: '#1f7a4d' }}>{title.trim()[0]?.toUpperCase()}</b>}</span>
      {small.map((id, i) => { const [x, y] = [[0.66, 0.16], [0.08, 0.2], [0.62, 0.62]][i]!; return <span key={id} className="absolute" style={{ left: size * x!, top: size * y! }}><Svg id={id} size={size * 0.27} /></span> })}
    </span>
  )
}
