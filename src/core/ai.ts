// Es ist bewusst keine KI eingebaut. Diese Texte kopiert man in ChatGPT,
// Claude oder Gemini und teilt die Antwort zurück in den Küchenzettel.
import { dietRule, type Diet } from './diet.ts'

const RULES = `Halte dich genau an das Format. Keine Einleitung, keine Erklärung, keine Tabelle.
Schreibe je Zutat eine Zeile: Artikel | Menge, Zusatz
Nutze deutsche Supermarktnamen im Plural (Zwiebeln, Eier, Räuchertofu). Mengen in g, ml, TL, EL, Stück, Bund, Dose, Becher oder Pck.
Zubereitungshinweise wie "gewürfelt" gehören nicht in die Zutatenzeile.`

const RECIPE = `Rezept: Name des Gerichts
Portionen: 4
Zeit: 30 Min.
Schwierigkeit: einfach
Kategorien: schnell, günstig
Zutaten:
Rote Linsen | 250 g
Kokosmilch | 1 Dose
Zubereitung:
1. Erster Schritt
2. Zweiter Schritt`

export const prompts = {
  list: `Mache aus dem folgenden Text, Foto oder Dokument eine Einkaufsliste.
${RULES}

Beispiel:
# Wocheneinkauf
Kartoffeln | 2 kg, festkochend
Sahne | 2 Becher
# Drogerie
Zahnpasta | sensitiv

Fasse gleiche Artikel zusammen. Hier ist der Text:
`,
  recipe: `Lies aus dem folgenden Text, Foto oder Dokument alle Rezepte heraus.
${RULES}
Erfinde nichts dazu. Trenne mehrere Rezepte durch eine Zeile mit ---

So sieht ein Rezept aus:
${RECIPE}

Hier ist das Rezept:
`,
  // Nur Namen: so wird meistens geplant
  ideas: (wishes: string, days: number, diet: Diet = 'alles') => `Schlage ${days} Abendessen vor.
${dietRule(diet)}${wishes ? `Wünsche: ${wishes}\n` : ''}Antworte nur mit einer Zeile je Tag, ohne Zutaten und ohne Einleitung:

Montag: Tomatensuppe
Dienstag: Kartoffelgratin
`,
  week: (wishes: string, days: number, servings: number, diet: Diet = 'alles') => `Plane ${days} Abendessen für ${servings} Personen.
${dietRule(diet)}${wishes ? `Wünsche: ${wishes}\n` : ''}${RULES}
Beginne jeden Tag mit einer Zeile "## Wochentag" und schreibe darunter das Rezept. Bei mehreren Gängen je Gang ein Rezept mit der Zeile "Gang: Vorspeise" oder "Gang: Nachspeise":

## Montag
${RECIPE}
`,
  pantry: (stock: string, servings: number, diet: Diet = 'alles', count = 3) => `Schlage ${count} Gerichte für ${servings} Personen vor, die möglichst viel von meinen Vorräten verbrauchen. Was bald abläuft, zuerst.
${dietRule(diet)}${RULES}
Trenne die Rezepte durch eine Zeile mit ---

So sieht ein Rezept aus:
${RECIPE}

Meine Vorräte:
${stock}
`,
}
