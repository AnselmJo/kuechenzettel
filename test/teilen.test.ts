// Beim Teilen schicken Apps einen Satz mit, je nach App und Sprache einen anderen. Der erste ist echt (Rückmeldung vom 30.12.2026),
// die übrigen sind nachgebaut. Es darf nie darauf ankommen, einen davon zu kennen
import { describe, expect, it } from 'vitest'
import { nameIn, readDish } from '../src/core/dishes.ts'
import { parseImport } from '../src/core/import.ts'
import { linkPatch, linkTitle, needsName, type Stored } from '../src/core/plan.ts'
import { pageFromHtml } from '../src/core/schema-org.ts'

const LINK = 'https://cookidoo.de/recipes/recipe/de-DE/r59322', NAME = 'Vollwert-Brötchen/Baguettes'
const SENTENCES = [
  'Schau dir dieses köstliche Rezept an, das ich auf Cookidoo gefunden habe:', 'Check out this delicious recipe I found on Cookidoo®:', 'Regarde cette délicieuse recette que j’ai trouvée sur Cookidoo® :',
  '¡Mira esta deliciosa receta que he encontrado en Cookidoo!:', 'Guarda questa ricetta deliziosa che ho trovato su Cookidoo:', 'Zobacz ten pyszny przepis, który znalazłam w Cookidoo:', 'Δες αυτή τη νόστιμη συνταγή που βρήκα στο Cookidoo:', '看看我在Cookidoo上找到的美味食譜：',
]
const shared = (text: string) => parseImport(text, { today: '2026-12-30' })

describe('der Satz aus der anderen App wird nie zum Namen', () => {
  it.each(SENTENCES)('%s', (s) => {
    expect(nameIn(`${s} ${NAME}`, LINK)).toBe(NAME); expect(nameIn(s, LINK)).toBe('')
    for (const text of [`${s} ${NAME} ${LINK}`, `${s} ${NAME}\n${LINK}`, `${s} \n\n\n${NAME}\n\n${LINK}`, `${s} ${LINK}\n${NAME}`, `${NAME}\n${s} ${LINK}`]) expect(shared(text), text).toEqual({ kind: 'links', links: [LINK], title: NAME })
    expect(shared(`${s} ${LINK}`)).toEqual({ kind: 'links', links: [LINK] })
    expect(readDish(`${s} ${NAME} ${LINK}`)).toEqual({ title: NAME, url: LINK }); expect(readDish(`${s} ${LINK}`)).toEqual({ title: '', url: LINK }) // auch in die Zeile eines Tages eingefügt
  })
  it('auch bei anderen Seiten und ohne Doppelpunkt', () => {
    expect(nameIn('Dieses Rezept habe ich auf BBC Good Food entdeckt', 'https://www.bbcgoodfood.com/recipes/x')).toBe('')
    expect(nameIn('Ich habe bei Chefkoch etwas für dich: Pizza: ganz einfach', 'https://www.chefkoch.de/rezepte/1')).toBe('Pizza: ganz einfach')
  })
  it('was jemand selbst schreibt, bleibt', () => {
    for (const [text, url] of [['Omas Kuchen', 'https://www.kuchen.de/1'], ['Linsencurry: mild', LINK], ['Brot für Samstag', 'https://br.de/1'], ['Cookidoo Linsencurry vegan', LINK]] as const) expect(nameIn(text, url)).toBe(text)
    expect(readDish(`Linsencurry ${LINK}`)).toEqual({ title: 'Linsencurry', url: LINK })
  })
})

describe('den Namen gibt die Rezeptseite', () => {
  const stored = (title: string): Stored => ({ id: 'r', title, source: 'cookidoo', url: LINK, ingredients: [{ name: 'Mehl' }] }), page = { title: NAME, source: 'cookidoo' as const, url: LINK, ingredients: [] }
  const renamed = (title: string) => linkPatch(stored(title), page, [{ id: 'e', date: '2026-12-31', title, recipeId: 'r' }])
  it('schon Gespeichertes mit Satz davor wird berichtigt, in Rezept und Woche', () => {
    for (const s of SENTENCES) { expect(needsName(stored(`${s} ${NAME}`))).toBe(true); expect(renamed(`${s} ${NAME}`)).toEqual([{ type: 'recipe', id: 'r', patch: { title: NAME } }, { type: 'plan', id: 'e', patch: { title: NAME } }]) }
    expect(renamed(`Das musst du probieren: ${NAME}`)).toHaveLength(2) // nennt die Seite nicht
    expect(renamed(linkTitle(LINK))).toHaveLength(2)
  })
  it('eigene Namen bleiben', () => { for (const own of ['Brötchen vom Papa', `Papas ${NAME}`]) { expect(needsName(stored(own))).toBe(false); expect(renamed(own)).toEqual([]) } })
  it('stellt sich Cookidoo nur selbst vor, ist das kein Name', () => {
    for (const t of ['Cookidoo® – das offizielle Thermomix®-Rezept-Portal', 'Cookidoo® – Meine Rezepte: Meine Kreationen', 'Cookidoo®']) expect(pageFromHtml(`<title>${t}</title>`, 'https://cookidoo.de/created-recipes/public/recipes/de-DE/1')).toBeUndefined()
    expect(pageFromHtml(`<meta property="og:title" content="${NAME}"/><title>${NAME} - Cookidoo® – das offizielle Thermomix®-Rezept-Portal</title>`, LINK)?.title).toBe(NAME)
  })
})

describe('Text aus ChatGPT, WhatsApp und Browser', () => {
  const list = (text: string) => { const got = shared(text); return got.kind === 'list' ? got.lists.flatMap((l) => l.items).map((i) => [i.name, i.amount?.value].filter((x) => x !== undefined).join(' ')) : got.kind }
  it('WhatsApp stellt Zeit und Namen vor jede Nachricht, iPhone und Android verschieden', () => {
    expect(list('[30.12.26, 18:02:11] Kim: Milch\n[30.12.26, 18:02:20] ~ Kim M.: 6 Eier\n\u200e[30.12.26, 18:03:01] Kim: \u200eBild weggelassen\n[30.12.26, 18:03:09] Kim: Brot')).toEqual(['Milch', 'Eier 6', 'Brot'])
    expect(list('30.12.26, 18:02 - Kim: Milch\n30.12.26, 18:03 - +49 170 000000: 6 Eier\n30.12.26, 18:04 - Kim: <Medien ausgeschlossen>')).toEqual(['Milch', 'Eier 6'])
    expect(shared('30.12.26, 18:02 - Kim: Montag: Dal\n30.12.26, 18:03 - Kim: Dienstag: Pizza').kind).toBe('week')
  })
  it('eine Bitte als Satz', () => {
    expect(list('Kannst du noch Milch, 6 Eier und Brot mitbringen?')).toEqual(['Milch', 'Eier 6', 'Brot'])
    expect(list('Bringst du bitte Butter mit?')).toEqual(['Butter'])
    const soup = shared('Rezept: Nudeln\nZutaten:\n500 g Nudeln\nZubereitung:\nBring 2 l Wasser mit Salz zum Kochen und gib die Nudeln hinein.'); expect(soup.kind === 'recipes' && soup.recipes[0]!.steps).toEqual(['Bring 2 l Wasser mit Salz zum Kochen und gib die Nudeln hinein.']) // im Rezept ist es ein Schritt
    expect(list('Wir brauchen noch Mehl und 2 Zitronen')).toEqual(['Mehl', 'Zitronen 2'])
  })
  it('Daten: ein Artikel, der so ähnlich anfängt, bleibt', () => expect(list('Brauner Zucker 500 g\nMitbringsel\nKannenreiniger')).toEqual(['Brauner Zucker 500', 'Mitbringsel', 'Kannenreiniger']))
  it('ChatGPT: Personen und Zeit in einer Zeile, Geplauder fällt weg', () => {
    const got = shared('Klar! Hier ist ein leckeres Rezept für dich:\n\n# 🍝 Linsen-Bolognese\n\n**Für 4 Personen** | ca. 35 Minuten\n\n## Zutaten\n* 250 g rote Linsen\n* 1 Dose (400 g) gehackte Tomaten\n* Salz, Pfeffer\n\n## Zubereitung\n1. **Linsen** waschen.\n2. Alles köcheln.\n\nGuten Appetit! 😊 Soll ich dir noch eine Einkaufsliste machen?')
    expect(got).toMatchObject({ kind: 'recipes', recipes: [{ title: 'Linsen-Bolognese', servings: 4, minutes: 35, steps: ['Linsen waschen.', 'Alles köcheln.'] }] })
  })
  it('ChatGPT: Wochenplan als Tabelle', () => expect(shared('Hier ist dein Plan:\n\n| Tag | Gericht |\n|---|---|\n| Montag | Linsensuppe |\n| Dienstag | Pizza |\n\nViel Spaß!')).toEqual({ kind: 'week', days: [{ date: '2027-01-04', title: 'Linsensuppe' }, { date: '2027-01-05', title: 'Pizza' }] }))
  it('Browser: Titel und Adresse, auch mit markierter Stelle', () => expect(shared('Kürbisrisotto | Kochseite\nhttps://example.org/risotto#:~:text=Zutaten')).toMatchObject({ kind: 'links', links: ['https://example.org/risotto'] }))
})
