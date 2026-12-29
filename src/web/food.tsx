// Kleine Bilder: jedes Lebensmittel hat eins, auch in Mehrzahl und mit Zusatz.
import { nameKey } from '../core/names.ts'
import file from './bilder.svg'

// Alle Bilder liegen in einer Datei neben dem Programm und kommen einmal ins Dokument, <use> zeigt sie von dort
export const loadPictures = async () => { const box = document.createElement('div'); box.hidden = true; box.innerHTML = await (await fetch(file)).text(); document.body.appendChild(box) }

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

const cache = new Map<string, string | undefined>()
export function picture(name: string): string | undefined {
  if (!cache.has(name)) cache.set(name, EXACT.get(nameKey(name)) ?? PARTS.find(([re]) => re.test(name))?.[1])
  return cache.get(name)
}


// Unbekanntes bekommt seinen Anfangsbuchstaben
export function Pic({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const id = picture(name)
  if (id) return <svg className={`shrink-0 ${className ?? ''}`} width={size} height={size} aria-hidden="true"><use href={`#${id}`} /></svg>
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-line font-bold text-ink ${className ?? ''}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>{name.trim()[0]?.toUpperCase()}</span>
}
