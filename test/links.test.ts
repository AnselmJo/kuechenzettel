import { describe, expect, it } from 'vitest'
import { recipeFromBringParser, recipeFromHtml } from '../src/core/schema-org.ts'
import { text } from './helpers.ts'

describe('Rezepte aus Links', () => {
  it('repariert, was Brings Leser falsch trennt (echte Antworten vom 29.12.2026)', () => {
    const r = recipeFromBringParser({ name: 'Lasagne', baseQuantity: 6, time: 'PT1H45M', items: [
      { itemId: 'Parmesan', spec: '130 g' }, { itemId: 'Hackfleisch', spec: '500 g, gemischt' }, { itemId: 'stückige Tomaten', spec: '1 Dose' },
      { itemId: '1⁄4 TL Pfeffer', spec: '1' }, { itemId: 'Basilikum', spec: '1 TL, getrocknet' }, { itemId: 'Lorbeerblätter', spec: '2, getrocknet' },
      { itemId: 'Salz', spec: '1⁄2 TL' }, { itemId: 'Prisen Muskat', spec: '2' }, { itemId: '1/2 TL Salz', spec: '1 - 1' }, { itemId: 'Zwiebeln', spec: '1' },
    ] }, 'https://cookidoo.de/recipes/recipe/de-DE/r1')!
    expect(r).toMatchObject({ source: 'cookidoo', servings: 6, minutes: 105 })
    expect(r.ingredients.map(text)).toEqual(['Parmesan | 130 g', 'Hackfleisch | 500 g | gemischt', 'stückige Tomaten | 1 Dose', 'Pfeffer | 1¼ TL', 'Basilikum | 1 TL | getrocknet', 'Lorbeerblätter | 2 | getrocknet', 'Salz | ½ TL', 'Muskat | 2 Prisen', 'Salz | 1½ TL', 'Zwiebeln | 1'])
  })
  it('schema.org in verschachtelter Seite', () => {
    const data = { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, { '@type': ['Recipe', 'NewsArticle'], name: 'Kartoffel&shy;suppe &amp; Brot', recipeYield: ['4', '4 Portionen'], prepTime: 'PT15M', cookTime: 'PT30M', image: { url: 'https://x.example/a.jpg' }, recipeIngredient: ['1 kg Kartoffeln, mehligkochend', '&frac12; Bund Suppengrün', '200&nbsp;ml Sahne'], recipeInstructions: [{ '@type': 'HowToSection', itemListElement: [{ '@type': 'HowToStep', text: 'Schälen.' }, { '@type': 'HowToStep', text: '<b>Kochen</b>.' }] }] }] }
    const r = recipeFromHtml(`<html><script type="application/ld+json">{kaputt</script><script type='application/ld+json'>${JSON.stringify(data)}</script></html>`, 'https://x.example/suppe')!
    expect(r).toMatchObject({ source: 'web', servings: 4, minutes: 45, imageUrl: 'https://x.example/a.jpg', steps: ['Schälen.', 'Kochen.'] })
    expect(r.ingredients.map(text)).toEqual(['Kartoffeln | 1 kg | mehligkochend', 'Suppengrün | ½ Bund', 'Sahne | 200 ml'])
  })
  it('Seite ohne Rezept', () => expect(recipeFromHtml('<html></html>', 'https://x.example')).toBeUndefined())
})
