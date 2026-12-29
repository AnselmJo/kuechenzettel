// Bring! kennt rund 440 Artikel mit Symbol und Abteilung. Intern heißen sie
// schweizerisch ("Rahm"). Wer "Sahne" ungeprüft schickt, bekommt einen
// eigenen Artikel ohne passendes Symbol. Hier wird übersetzt.
import { nameKey, splitAdjective } from '../core/names.ts'

export interface CatalogHit { itemId: string; name: string; variant?: string; known: boolean }

// Alltagsnamen -> Name im deutschen Bring!-Katalog, dazu was sonst verloren ginge
const SYNONYMS: Record<string, [string, string?]> = {
  schlagsahne: ['Sahne'], kochsahne: ['Sahne', 'zum Kochen'], 'süße Sahne': ['Sahne'], Vollmilch: ['Milch'], 'H-Milch': ['Milch', 'H-Milch'],
  Ei: ['Eier'], Knoblauchzehe: ['Knoblauch'], Knoblauchknolle: ['Knoblauch'], Möhre: ['Karotten'], 'gelbe Rübe': ['Karotten'], Mohrrübe: ['Karotten'],
  Paprikaschote: ['Paprika'], Lauchzwiebel: ['Frühlingszwiebeln'], Schlangengurke: ['Gurke'], Salatgurke: ['Gurke'], Porree: ['Lauch'], Knollensellerie: ['Sellerie', 'Knolle'], Staudensellerie: ['Sellerie', 'Staude'], Stangensellerie: ['Sellerie', 'Staude'],
  'stückige Tomaten': ['Dosentomaten', 'stückig'], 'gehackte Tomaten': ['Dosentomaten', 'gehackt'], 'passierte Tomaten': ['Dosentomaten', 'passiert'], 'geschälte Tomaten': ['Dosentomaten', 'geschält'], Kirschtomate: ['Cherrytomaten'], Cocktailtomate: ['Cherrytomaten'], Rispentomate: ['Tomaten', 'Rispe'],
  'gemischtes Hackfleisch': ['Hackfleisch', 'gemischt'], Rinderhackfleisch: ['Hackfleisch', 'Rind'], Rinderhack: ['Hackfleisch', 'Rind'], Hack: ['Hackfleisch'], Hähnchenbrustfilet: ['Hähnchenbrust'], Hühnerbrust: ['Hähnchenbrust'], Hähnchenfilet: ['Hähnchenbrust'], Lachsfilet: ['Lachs', 'Filet'],
  Lasagneplatte: ['Lasagne', 'Platten'], Lorbeerblatt: ['Lorbeer'], Speisequark: ['Quark'], Naturjoghurt: ['Joghurt', 'natur'], Joghurt: ['Joghurt'], Jogurt: ['Joghurt'], Stärke: ['Speisestärke'], Maisstärke: ['Speisestärke'], Weizenmehl: ['Mehl'], Rapsöl: ['Öl', 'Raps'], Sonnenblumenöl: ['Öl', 'Sonnenblume'], Pflanzenöl: ['Öl'],
  Gemüsebrühpulver: ['Gemüsebrühe', 'Pulver'], Fleischbrühe: ['Brühe', 'Fleisch'], Hühnerbrühe: ['Brühe', 'Huhn'], Champignon: ['Champignons'], Klopapier: ['Toilettenpapier'], Toastbrot: ['Toast'], Haushaltsrolle: ['Küchenrolle'], Orangen: ['Orange'], Parmesankäse: ['Parmesan'], Schafskäse: ['Feta'], Fetakäse: ['Feta'], Frühstücksspeck: ['Bacon'], Süßkartoffel: ['Süßkartoffeln'], Creme: ['Crème fraîche'], 'Creme fraiche': ['Crème fraîche'], Limetten: ['Limette'], Zitronen: ['Zitrone'], Zitronensaft: ['Zitrone', 'Saft'], Kochschinken: ['Kochschinken'], Rinderbrühe: ['Brühe', 'Rind'], Risotto: ['Risottoreis'], Semmel: ['Brötchen'], Schokoraspel: ['Schokolade', 'Raspel'], Walnusskerne: ['Walnüsse'], Mandelkerne: ['Mandeln'], Zimtstange: ['Zimt', 'Stange'], Spüli: ['Spülmittel'], Butterschmalz: ['Butterschmalz'],
}

export interface Catalog { find(name: string): CatalogHit; label(itemId: string): string }

// articles: Bring!s eigene Datei, Schlüssel = interner Name, Wert = deutscher Name
export function createCatalog(articles: Record<string, string>): Catalog {
  const byKey = new Map<string, [string, string]>()
  const byName = new Map<string, [string, string]>()
  const labels = new Map<string, string>()
  for (const [itemId, name] of Object.entries(articles)) {
    labels.set(itemId, name)
    byName.set(name.toLowerCase(), [itemId, name])
    const key = nameKey(name)
    if (!byKey.has(key)) byKey.set(key, [itemId, name])
  }
  const synonyms = new Map(Object.entries(SYNONYMS).map(([from, to]) => [nameKey(from), to]))

  const direct = (name: string): CatalogHit | undefined => {
    const key = nameKey(name)
    const hit = byName.get(name.toLowerCase()) ?? byKey.get(key)
    if (hit) return { itemId: hit[0], name: hit[1], known: true }
    const syn = synonyms.get(key)
    const target = syn && byKey.get(nameKey(syn[0]))
    return target ? { itemId: target[0], name: target[1], known: true, ...(syn[1] && { variant: syn[1] }) } : undefined
  }

  return {
    label: (itemId) => labels.get(itemId) ?? itemId,
    find(name) {
      const hit = direct(name)
      if (hit) return hit
      // "rote Zwiebeln" -> Zwiebeln, Zusatz "rot"
      const { adjective, rest } = splitAdjective(name)
      if (adjective) {
        const inner = direct(rest)
        if (inner) return { ...inner, variant: [inner.variant, adjective].filter(Boolean).join(', ') }
      }
      const clean = name.charAt(0).toUpperCase() + name.slice(1)
      return { itemId: clean, name: clean, known: false }
    },
  }
}
