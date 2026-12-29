// Zutatennamen aufräumen und vergleichbar machen.

// Nur wichtig beim Kochen, nicht beim Einkaufen. Alles Unbekannte bleibt erhalten.
const PREP = [
  /\b(?:sehr |ganz )?(?:fein|grob|klein|dünn|dick)?\s*(?:gewürfelte?[nrs]?|gehackte?[nrs]?|geschnittene?[nrs]?|geschnitten|geschälte?[nrs]?|geschält|halbierte?[nrs]?|halbiert|geviertelte?[nrs]?|geviertelt|gedrittelt|gewaschene?[nrs]?|gewaschen|geputzt|geputzte?[nrs]?|abgetropfte?[nrs]?|abgetropft|abgespült|zerzupft|zerkleinert|zerdrückt|gepresste?[nrs]?|gepresst|geschmolzene?[nrs]?|geschmolzen|zerlassen|verquirlte?[nrs]?|verquirlt|geraspelte?[nrs]?|geraspelt|gehobelt|gezupft|abgezupft|aufgetaut|eingeweicht|vorgekocht|gekocht|gegart)\b/i,
  /\bin (?:(?:feine[nr]?|dünne[nr]?|dicke[nr]?|kleine[nr]?|grobe[nr]?|großen?|mundgerechten?)\s+)?(?:stücken?|scheiben|streifen|würfeln?|ringen?|spalten|stiften|röschen|hälften|halbringen?)\b.*$/i,
  /\b(?:zum|zur|für (?:das|die|den)|fürs) (?:ein)?(?:fetten|braten|anbraten|garnieren|garnitur|bestreuen|bestäuben|bestreichen|servieren|dekorieren|dekoration|ausrollen|bemehlen|abschmecken|würzen|deko|form|blech|arbeitsfläche)\b.*$/i,
  /\b(?:und|sowie|oder)? ?(?:etwas|ein wenig) (?:mehr|zusätzlich)\b.*$/i,
  /\bnach (?:geschmack|belieben|bedarf|wunsch|gusto)\b/i,
  /\b(?:zimmerwarme?[nrs]?|raumtemperatur|weiche?[nrs]?|kalte?[nrs]?|lauwarme?[nrs]?|warme?[nrs]?|heiße?[nrs]?|kühlschrankkalt|optional|ohne (?:stiel|kerne|schale|haut|strunk)|nur (?:die )?blätter|entkernte?[nrs]?|entkernt)\b/i,
  /^\s*(?:ca\.?|circa|etwa|à|je)?\s*\d+(?:[.,]\d+)?\s*(?:-|–|x)?\s*(?:\d+(?:[.,]\d+)?)?\s*(?:x\s*\d+\s*)?(?:cm|mm|g|platten|stück)\s*(?:groß|dick|lang)?\s*$/i,
  /^\s*(?:siehe|s\.) .*$/i,
]

const FOLD: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u', ß: 'ss', é: 'e', è: 'e', ê: 'e', à: 'a', â: 'a', ô: 'o', î: 'i', ç: 'c', ñ: 'n' }
export const fold = (s: string) => s.toLowerCase().replace(/[äöüßéèêàâôîçñ]/g, (c) => FOLD[c] ?? c)

// Unregelmäßiges und Wörter, die sonst verwechselt würden
const STEMS: Record<string, string> = { eier: 'ei', ei: 'ei', eis: 'eis', krauter: 'krauter', kraut: 'kraut', nusse: 'nuss', nuss: 'nuss', glaser: 'glas', kasse: 'kasse', reis: 'reis', mais: 'mais', essen: 'essen', wasser: 'wasser', eiern: 'ei' }

function stemWord(word: string): string {
  if (STEMS[word]) return STEMS[word]!
  let w = word
  for (let i = 0; i < 3; i++) {
    const next = w.replace(/(?:en|er|n|e|s)$/, '')
    if (next === w || next.length < 4) break
    w = next
  }
  return w
}

// Verschiedene Wörter für dasselbe (bereits auf den Wortstamm gekürzt)
const EQUAL: Record<string, string> = { karott: 'mohr', weintraub: 'traub', semmelbrosel: 'paniermehl', marmelad: 'konfitur', 'pomm frit': 'pomm' }

// Vergleichsschlüssel: "Rote Zwiebeln" und "rote Zwiebel" ergeben dasselbe
const cache = new Map<string, string>()
export function nameKey(name: string): string {
  let key = cache.get(name)
  if (key === undefined) {
    key = fold(name).replace(/[^a-z0-9%]+/g, ' ').trim().split(' ').filter(Boolean).map(stemWord).join(' ')
    key = EQUAL[key] ?? key
    if (cache.size > 5000) cache.clear()
    cache.set(name, key)
  }
  return key
}

export interface CleanName { name: string; note?: string; prep?: string }

// "Zwiebel (ca. 60 g), halbiert" -> Name "Zwiebel", Zubereitung "ca. 60 g, halbiert"
export function cleanName(input: string): CleanName {
  const notes: string[] = []
  const prep: string[] = []
  const sort = (part: string) => {
    const p = part.trim().replace(/^[,;:–-]+|[,;:–-]+$/g, '').trim()
    if (!p) return
    let rest = p
    for (const rule of PREP) rest = rest.replace(rule, ' ')
    rest = rest.replace(/\s+/g, ' ').replace(/^(?:und|oder|,|;)+\s*|\s*(?:und|oder|,|;)+$/gi, '').trim()
    if (rest !== p) rest = rest.replace(/(?:^|\s)(?:gut|sehr|fein|grob|frisch|gründlich)$/i, '').trim()
    if (rest) notes.push(rest)
    if (rest !== p) prep.push(p)
  }
  let s = input.replace(/\s+/g, ' ').trim()
  // Klammern
  s = s.replace(/\(([^()]*)\)/g, (_all, inner: string) => { inner.split(/[;·]|,(?!\d)/).forEach(sort); return ' ' }).replace(/[()]/g, ' ')
  // Alles nach dem ersten Komma (aber nicht "3,5 %")
  const comma = s.search(/,(?!\d)/)
  if (comma >= 0) { s.slice(comma + 1).split(/,(?!\d)|;/).forEach(sort); s = s.slice(0, comma) }
  // Zubereitung ohne Komma: "Parmesan in Stücken", "Butter zum Einfetten"
  for (const rule of PREP.slice(1, 5)) s = s.replace(rule, (hit) => { prep.push(hit.trim()); return ' ' })
  // Vorangestellt oder nachgestellt: "gehackte Petersilie", "Hackfleisch gut zerzupft"
  s = s.replace(new RegExp(`^${PREP[0]!.source}\\s+(?=\\p{L})`, 'iu'), (hit) => { prep.push(hit.trim()); return '' })
  s = s.replace(new RegExp(`\\s(?:gut |frisch )?${PREP[0]!.source.slice(2)}\\s*$`, 'iu'), (hit) => { prep.push(hit.trim()); return '' })
  s = s.trim().replace(/\s+(type?\.?\s?\d+|\d+(?:[.,]\d+)?\s?%(?:\s?(?:fett|kakao|vol)\.?)?|\d+er(?:[\s-]?(?:pack(?:ung)?|pck\.?))?|(?:größe|gr\.)\s\w{1,3})$/i, (hit) => { notes.unshift(hit.trim()); return '' })
  s = s.replace(/^(saft|abrieb|schale)(?:\s+(?:und|&)\s+(?:saft|abrieb|schale))?\s+(?:von\s+)?(?:einer|1)\s+(?:bio-?\s?)?(\p{L}+)$/iu, (hit, what: string, fruit: string) => { notes.unshift(/bio/i.test(hit) ? `${what}, Bio` : what); return fruit })
  s = s.replace(/\s+(trocken|frisch|getrocknet|gemahlen|gerieben|tiefgekühlt|TK|bio)$/i, (hit) => { notes.unshift(hit.trim()); return '' })
  s = s.replace(/\s+/g, ' ').replace(/^[\s,;:.–-]+|[\s,;:–-]+$/g, '').trim()
  const uniq = (list: string[]) => [...new Set(list)].join(', ') || undefined
  return { name: s, note: uniq(notes), prep: uniq(prep) }
}

// Eigenschaften, die vor dem Namen stehen und beim Zusammenfassen nach hinten wandern
const ADJECTIVE = /^(rote?[rsn]?|gelbe?[rsn]?|grüne?[rsn]?|weiße?[rsn]?|braune?[rsn]?|schwarze?[rsn]?|bunte?[rsn]?|große?[rsn]?|kleine?[rsn]?|mittelgroße?[rsn]?|frische?[rsn]?|getrocknete?[rsn]?|gemahlene?[rsn]?|geriebene?[rsn]?|passierte?[rsn]?|stückige?[rsn]?|gehackte?[rsn]?|glatte?[rsn]?|krause?[rsn]?|reife?[rsn]?|junge?[rsn]?|ganze?[rsn]?|gemischte?[rsn]?|griechische?[rsn]?|festkochende?[rsn]?|mehligkochende?[rsn]?|fettarme?[rsn]?|magere?[rsn]?|geräucherte?[rsn]?|gesalzene?[rsn]?|ungesalzene?[rsn]?|laktosefreie?[rsn]?|vegane?[rsn]?|tiefgekühlte?[rsn]?|TK|TK-|Bio|Bio-)[\s-]+(?=\p{L})/iu

const BASE: Record<string, string> = { rot: 'rot', gelb: 'gelb', 'grün': 'grün', 'weiß': 'weiß', braun: 'braun', schwarz: 'schwarz' }
export function splitAdjective(name: string): { adjective?: string; rest: string } {
  const hit = ADJECTIVE.exec(name)
  if (!hit) return { rest: name }
  const word = hit[1]!.replace(/-$/, '')
  const bare = word === 'TK' || word === 'Bio' ? word : word.toLowerCase().replace(/(?:e[rsn]?)$/, '')
  return { adjective: BASE[bare] ?? bare, rest: name.slice(hit[0].length).trim() }
}
