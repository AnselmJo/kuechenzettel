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
