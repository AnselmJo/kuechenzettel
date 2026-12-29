// Passt ein Rezept zur Ernährung des Haushalts? Ein Hinweis, keine Garantie.
export const DIETS = ['alles', 'vegetarisch', 'vegan'] as const
export type Diet = (typeof DIETS)[number]
const START = '(?<!\\p{L})', END = '(?!\\p{L})'
const FINE = /vegan|vegetar|veggie|pflanzlich|soja|tofu|seitan|jackfruit|fleischtomate|fruchtfleisch|kokosfleisch|kürbisfleisch/iu
const MEAT = new RegExp([
  'fleisch', 'speck(?!le)', 'schinken', 'salami', 'wurst', 'würst', 'chorizo', 'hähnchen', 'hühner', `${START}huhn`, `${START}pute`, 'truthahn', `${START}ente(?:n|nbrust|nkeule)?${END}`, `${START}gans${END}`, 'gänse', `${START}rind(?:er|s|${END})`, `${START}kalb`, `${START}lamm`, 'schwein', 'bacon', 'pancetta', 'prosciutto', 'guanciale', `${START}mett${END}`, 'mettwurst', `${START}hack(?:bällchen|steak|braten|${END})`, `${START}steak`, 'kaninchen', `${START}wild(?:schwein|ragout|gulasch|${END})`, `${START}reh`,
  'fisch', 'lachs', 'forelle', 'kabeljau', 'dorsch', 'garnele', 'shrimp', 'krabbe', 'scampi', 'muschel', 'calamar', 'sardelle', 'sardine', 'anchovi', 'gelatine', 'schmalz',
].join('|'), 'iu')
const ANIMAL = new RegExp([`${START}milch`, 'vollmilch', 'buttermilch', `${START}sahne`, 'schlagsahne', 'kochsahne', `${START}butter${END}`, 'käse', 'parmesan', 'mozzarella', 'feta', 'ricotta', 'mascarpone', 'joghurt', 'quark', 'schmand', 'crème fraîche', 'skyr', `${START}ei(?:er|gelb|weiß|klar)?${END}`, 'honig'].join('|'), 'iu')

export function unsuitable(names: string[], diet: Diet): string[] {
  if (diet === 'alles') return []
  return [...new Set(names.filter((n) => !FINE.test(n) && (MEAT.test(n) || (diet === 'vegan' && ANIMAL.test(n)))))]
}
export const dietRule = (diet: Diet) => (diet === 'vegan' ? 'Alles ist vegan: nichts vom Tier.\n' : diet === 'vegetarisch' ? 'Alles ist vegetarisch: kein Fleisch, kein Fisch, keine Gelatine.\n' : '')
