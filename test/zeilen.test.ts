import { describe, expect, it } from 'vitest'
import { parseImport, parseLine } from '../src/core/import.ts'
import { text } from './helpers.ts'

// Links die Schreibweise, rechts "Name | Menge | Untertitel"
const LINES: [string, string][] = [
  // dieselbe Sahne, sechs Schreibweisen
  ['2 Becher Sahne (laktosefrei)', 'Sahne | 2 Becher | laktosefrei'],
  ['Sahne | 2 Becher, laktosefrei', 'Sahne | 2 Becher | laktosefrei'],
  ['- Sahne: 2 Becher, laktosefrei', 'Sahne | 2 Becher | laktosefrei'],
  ['Sahne - 2 Becher laktosefrei', 'Sahne | 2 Becher | laktosefrei'],
  ['Sahne, laktosefrei, 2 Becher', 'Sahne | 2 Becher | laktosefrei'],
  ['* **Sahne** – 2 Becher, laktosefrei', 'Sahne | 2 Becher | laktosefrei'],
  // Menge vorne, hinten, geklebt
  ['500g Mehl', 'Mehl | 500 g'], ['Mehl 500 g', 'Mehl | 500 g'], ['500 g | Mehl', 'Mehl | 500 g'], ['500 | g | Mehl', 'Mehl | 500 g'],
  ['Mehl Type 405 1 kg', 'Mehl | 1 kg | Type 405'], ['1.000 g Kartoffeln, festkochend', 'Kartoffeln | 1 kg | festkochend'],
  ['Eier 6', 'Eier | 6'], ['6 Eier (Größe M)', 'Eier | 6 | Größe M'], ['Milch x2', 'Milch | 2'], ['2x Milch', 'Milch | 2'],
  ['2 x 400 g Tomaten, stückig', 'Tomaten | 800 g | stückig'], ['Cola Zero 1,5l', 'Cola Zero | 1½ l'], ['1,5 l Milch, 3,5 % Fett', 'Milch | 1½ l | 3,5 % Fett'], ['Milch 3,5 %', 'Milch | 3,5 %'],
  // Brüche, Bereiche, Wörter
  ['1 ¼ TL Pfeffer', 'Pfeffer | 1¼ TL'], ['1¼ TL Pfeffer', 'Pfeffer | 1¼ TL'], ['1/2 TL Salz', 'Salz | ½ TL'], ['1 1/2 TL Salz', 'Salz | 1½ TL'], ['1 - 1 ½ TL Salz', 'Salz | 1½ TL'], ['ca. 200–250 g Reis', 'Reis | 250 g'],
  ['eine Prise Zucker', 'Zucker | 1 Prise'], ['ein halber Bund Dill', 'Dill | ½ Bund'], ['2 Prisen Muskat', 'Muskat | 2 Prisen'],
  // So schreibt Cookidoo
  ['Parmesan in Stücken | 130 g', 'Parmesan | 130 g'], ['Möhren in Stücken (2 cm) | 200 g', 'Möhren | 200 g'], ['Zwiebel (ca. 60 g), halbiert | 1', 'Zwiebel | 1'],
  ['Hackfleisch, gemischt gut zerzupft | 500 g', 'Hackfleisch | 500 g | gemischt'], ['stückige Tomaten (400 g) | 1 Dose', 'stückige Tomaten | 1 Dose | à 400 g'],
  ['Basilikum, getrocknet | 1 TL', 'Basilikum | 1 TL | getrocknet'], ['Butter in Stücken, und etwas mehr zum Einfetten | 50 g', 'Butter | 50 g'], ['Muskat | 2 Prisen', 'Muskat | 2 Prisen'],
  // Alltag
  ['1 Bund glatte Petersilie, fein gehackt', 'glatte Petersilie | 1 Bund'], ['3 EL Olivenöl zum Braten', 'Olivenöl | 3 EL'], ['Klopapier 10er Pack', 'Klopapier | 10er Pack'], ['Saft einer Zitrone', 'Zitrone | Saft'],
  ['☐ Hafermilch', 'Hafermilch'], ['1. Butter', 'Butter'], ['[ ] Brot', 'Brot'], ['🥛 Milch', 'Milch'], ['Spülmaschinentabs', 'Spülmaschinentabs'], ['TK-Erbsen 300g', 'TK-Erbsen | 300 g'],
]

describe('eine Zeile, viele Schreibweisen', () => {
  it.each(LINES)('%s', (line, expected) => expect(text(parseLine(line))).toBe(expected))
  it('markiert Unklares, statt zu raten', () => {
    for (const line of ['Brot oder Brötchen?', 'Schau mal ob wir noch genug Nudeln für Samstag haben', '7up']) expect(parseLine(line)?.check, line).toBeTruthy()
    expect(LINES.filter(([l]) => parseLine(l)?.check)).toEqual([])
  })
})

const list = (input: string) => {
  const r = parseImport(input, { today: '2026-12-29' })
  if (r.kind !== 'list') throw new Error(`erkannt als ${r.kind}`)
  return r.lists.map((l) => ({ target: l.target, items: l.items.map(text) }))
}

describe('ganze Listen', () => {
  it('eine Zeile mit Kommas', () => expect(list('Milch, 6 Eier, Brot, 500 g Mehl und Butter')[0]!.items).toEqual(['Milch', 'Eier | 6', 'Brot', 'Mehl | 500 g', 'Butter']))
  it('Kommas mit Zusätzen', () => expect(list('Sahne, laktosefrei, Butter, Käse, gerieben, 200 g')[0]!.items).toEqual(['Sahne | laktosefrei', 'Butter', 'Käse | 200 g | gerieben']))
  it('KI-Format mit mehreren Bring!-Listen', () => {
    expect(list('# Wocheneinkauf\nHähnchenbrust | 500 g, Bio\nSahne | 2 Becher\n\n# Drogerie\nZahnpasta | sensitiv')).toEqual([
      { target: 'Wocheneinkauf', items: ['Hähnchenbrust | 500 g | Bio', 'Sahne | 2 Becher'] },
      { target: 'Drogerie', items: ['Zahnpasta | sensitiv'] },
    ])
  })
  it('KI-Antwort mit Drumherum', () => {
    const answer = 'Klar, hier ist deine Einkaufsliste:\n\n**Gemüse:**\n- 3 Zwiebeln\n- 2 Knoblauchzehen\n\n**Kühlregal:**\n- 200 ml Sahne\n\nMöchtest du noch ein Dessert ergänzen?'
    expect(list(answer)[0]!.items).toEqual(['Zwiebeln | 3', 'Knoblauch | 2 Zehen', 'Sahne | 200 ml'])
  })
  it('Markdown-Tabelle und CSV', () => {
    expect(list('| Artikel | Menge | Notiz |\n|---|---|---|\n| Mehl | 500 g | Type 550 |\n| Hefe | 1 Würfel | |')[0]!.items).toEqual(['Mehl | 500 g | Type 550', 'Hefe | 1 Würfel'])
    expect(list('Artikel;Menge;Einheit;Notiz\nMehl;500;g;Type 550\nEier;6;;Bio')[0]!.items).toEqual(['Mehl | 500 g | Type 550', 'Eier | 6 | Bio'])
  })
  it('WhatsApp-Nachricht', () => expect(list('Hi, kannst du noch mitbringen:\nMilch 2x\nBrot\nSalz und Pfeffer')[0]!.items).toEqual(['Milch | 2', 'Brot', 'Salz', 'Pfeffer']))
  it('verschluckt kein Wort (2.000 zufällige Zeilen)', () => {
    const names = ['Mehl', 'rote Zwiebeln', 'Hähnchenbrust', 'Crème fraîche', 'Kokosmilch', 'Süßkartoffeln', 'Toilettenpapier'], amounts = ['', '500 g', '2', '1,5 l', '½ Bund', '3 EL', '1–2'], notes = ['', 'Bio', 'laktosefrei', 'fein gehackt', 'vom Markt', 'Type 405', '3,5 %']
    let seed = 7
    const pick = <T,>(a: T[]) => a[(seed = (seed * 1103515245 + 12345) % 2147483648) % a.length]!
    const shapes = [(a: string, n: string, x: string) => `${a} ${n}${x && `, ${x}`}`, (a: string, n: string, x: string) => `- ${n}: ${[a, x].filter(Boolean).join(', ')}`, (a: string, n: string, x: string) => `${n} | ${a} | ${x}`, (a: string, n: string, x: string) => `${n} ${x && `(${x})`} ${a}`, (a: string, n: string, x: string) => `${n} – ${[a, x].filter(Boolean).join(' ')}`]
    for (let i = 0; i < 2000; i++) {
      const [a, n, x] = [pick(amounts), pick(names), pick(notes)], line = pick(shapes)(a, n, x), items = list(line).flatMap((l) => l.items), full = parseLine(line)!
      expect(items, line).toHaveLength(1)
      const all = [full.name, full.note, full.prep].join(' ')
      for (const word of `${n} ${x}`.split(/[\s(),]+/).filter((w) => /[a-zäöü]{3}/i.test(w))) expect(all, `${line} -> ${all}`).toContain(word)
      if (a) expect(full.amount, line).toBeTruthy()
    }
  })
  it('200 Zeilen gehen nicht verloren', () => expect(list(Array.from({ length: 200 }, (_, i) => `${i + 1} g Zutat${'abcdefghij'[i % 10]}${'klmnopqrst'[Math.floor(i / 10) % 10]}${i >= 100 ? 'x' : ''}`).join('\n'))[0]!.items).toHaveLength(200))
})

describe('Links, Rezepte, Wochenpläne', () => {
  it('geteilter Cookidoo-Link', () => {
    expect(parseImport('Schau dir dieses Rezept an: Lasagne https://cookidoo.de/recipes/recipe/de-DE/r403192?utm_source=share', { today: '2026-12-29' }))
      .toMatchObject({ kind: 'links', links: ['https://cookidoo.de/recipes/recipe/de-DE/r403192'] })
  })
  it('Rezept nach Vorlage', () => {
    const r = parseImport('Rezept: Linsen-Dal\nPortionen: 4\nZeit: 1 Std. 10 Min.\nKategorien: vegan, schnell\nZutaten:\nRote Linsen | 250 g\nKokosmilch | 1 Dose\nSalz und Pfeffer\nZubereitung:\n1. Linsen waschen.\n2. 20 Minuten köcheln.', { today: '2026-12-29' })
    expect(r).toMatchObject({ kind: 'recipes', recipes: [{ title: 'Linsen-Dal', servings: 4, minutes: 70, tags: ['vegan', 'schnell'], steps: ['Linsen waschen.', '20 Minuten köcheln.'] }] })
    expect(r.kind === 'recipes' && r.recipes[0]!.ingredients.map(text)).toEqual(['Rote Linsen | 250 g', 'Kokosmilch | 1 Dose', 'Salz', 'Pfeffer'])
  })
  it('zwei freie Rezepte aus einer KI', () => {
    const r = parseImport('Gerne! Hier zwei Ideen:\n\n## Tomatensuppe\n**Zutaten für 2 Personen:**\n- 1 Dose Tomaten\n- 1 Zwiebel\n\n**Zubereitung:**\n1. Kochen.\n\n## Ofengemüse\n### Zutaten\n- 500 g Kartoffeln\n### Zubereitung\nBacken.', { today: '2026-12-29' })
    expect(r.kind === 'recipes' && r.recipes.map((x) => [x.title, x.servings, x.ingredients.length, x.steps?.length])).toEqual([['Tomatensuppe', 2, 2, 1], ['Ofengemüse', undefined, 1, 1]])
  })
  it('Wochenplan als Text, Tabelle und mit Datum', () => {
    const week = (t: string) => { const r = parseImport(t, { today: '2026-12-29' }); return r.kind === 'week' ? r.days.map((d) => `${d.date} ${d.title}${d.url ? ' +Link' : ''}`) : r.kind }
    // Dienstag, 29.12.2026: Montag meint den 4. Januar, die Tage danach folgen darauf
    expect(week('Montag: Lasagne\nDienstag: Reste\nMittwoch: [Dal](https://cookidoo.de/recipes/recipe/de-DE/r1)')).toEqual(['2027-01-04 Lasagne', '2027-01-05 Reste', '2027-01-06 Dal +Link'])
    expect(week('| Tag | Gericht |\n|---|---|\n| Mo | Pizza |\n| Di | Suppe |')).toEqual(['2027-01-04 Pizza', '2027-01-05 Suppe'])
    expect(week('Dienstag Pizza\nDienstag: Salat\nMittwoch Suppe')).toEqual(['2026-12-29 Pizza', '2026-12-29 Salat', '2026-12-30 Suppe'])
    expect(week('29.12. Pizza\n30.12. Nudelauflauf')).toEqual(['2026-12-29 Pizza', '2026-12-30 Nudelauflauf'])
    expect(week('30.12. – Raclette\n02.01.: Nudeln')).toEqual(['2026-12-30 Raclette', '2027-01-02 Nudeln'])
  })
  it('erst der Plan, dann die Rezepte: über den Titel zugeordnet, nichts geht verloren', () => {
    const r = parseImport('Montag: Dal\nDienstag: Pizza\n\nRezept: Dal\nZutaten:\nLinsen | 200 g\n\nRezept: Kuchen\nZutaten:\nMehl | 300 g', { today: '2026-12-29' })
    expect(r.kind === 'week' && [r.days.map((d) => [d.date, d.title, d.recipe?.ingredients.length]), r.extra?.map((x) => x.title)]).toEqual([[['2027-01-04', 'Dal', 1], ['2027-01-05', 'Pizza', undefined]], ['Kuchen']])
  })
  it('Wochenplan mit vollständigen Rezepten', () => {
    const r = parseImport('## Mittwoch\nRezept: Chili\nPortionen: 4\nZutaten:\nHackfleisch | 400 g\nZubereitung:\nKochen\n\n## Donnerstag\nRezept: Curry\nZutaten:\nKokosmilch | 1 Dose\nZubereitung:\nKochen', { today: '2026-12-29' })
    expect(r).toMatchObject({ kind: 'week', days: [{ date: '2026-12-30', title: 'Chili', recipe: { servings: 4 } }, { date: '2026-12-31', title: 'Curry' }] })
  })
})
