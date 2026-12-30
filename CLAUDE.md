# Küchenzettel

Gemeinsame Essens- und Einkaufszentrale für einen Haushalt. Meistens wird nur mit Namen und Cookidoo-Links geplant, Zutaten sind ein Zusatz. Sind welche da, gehen sie mit einem Tipp an Bring!. Der Haushalt des Nutzers isst vegetarisch, Beispiele deshalb auch.
Sprache der App, Kommentare und Doku: Deutsch. Code-Bezeichner: Englisch.

## Befehle

- `npm test` Kern und Bring!-Übergabe gegen eine Attrappe
- `npm run test:server` echter Worker mit Durable Objects, zwei Handys, Attrappe
- `npm run test:app` die ganze App in echten Browsern gegen Worker und Attrappe (braucht installiertes Chrome). Teile in scripts/app laufen gleichzeitig, einzeln mit `node scripts/app/extras.ts`
- `npm run typen` Typprüfung, `npm run build` Typen und Bau
- `npm run tempo` Zeiten messen, `npm run demo` klickbaren Entwurf nach docs/entwurf.html bauen
- `npm run dev` Oberfläche, dazu `npm run server` und `npm run bring-attrappe` (.dev.vars.example nach .dev.vars kopieren)
- `npm run planb` derselbe Server zu Hause hinter Caddy, siehe docs/planb.md
- `npm run vorabtest` echtes Bring!-Konto, nur der Nutzer startet das selbst

## Aufbau

- `src/core` reine Logik, ohne Netz, Uhr und Zufall. Läuft auf Handy und Server.
  model.ts (was gespeichert werden darf, auch für den Server), settings.ts (alle Einstellungen), dishes.ts (Gerichte nur mit Name oder Link), plan.ts (Getipptes und Eingefügtes in Woche und Rezepte), diet.ts, lists.ts (mehrere Listen), import.ts (Text erkennen), demand.ts (Bedarf), reconcile.ts (Abgleich mit Bring!), units.ts, names.ts, spec.ts (Untertitel), course.ts (Gänge), stock.ts (übliche Einheiten der Vorräte), bundles.ts (Verlauf gebündelt), export.ts, ai.ts (Anweisungen zum Kopieren), edit.ts (Rezept als Text ändern), pdf.ts (Zeilen aus einem PDF), pantry.ts, suggest.ts, ideas.ts (Vorschläge), marks.ts (dringend, Angebot, wenn's passt), season.ts (Kalender), schema-org.ts, sync.ts
- `src/bring` Zugang zu Bring!: client.ts (inoffiziell), official.ts (offizieller Import), catalog.ts (Artikel mit Symbol)
- `src/server` worker.ts (Tür, Rechte, Wege), http.ts (Größen, fremde Seiten, Kopfzeilen), guard.ts (Bremse), household.ts (ein Durable Object je Haushalt), person.ts (eins je Person), schema.ts, crypto.ts
- `src/web` Oberfläche nach docs/oberflaeche.md. bereiche.ts (Seiten: Week, Recipes, Shopping, Pantry), App.tsx (Rahmen), go.ts (Wege), Dish.tsx (ein Gericht-Blatt für alle), sheets.ts (Blätter, die nach dem Start geladen werden), ui.tsx (Bausteine), shop.ts (Bedarf senden), Check.tsx (vor dem Senden durchgehen, steht immer davor), Bought.tsx (nach dem Einkauf in den Vorrat), Edit.tsx und photo.ts (Rezept bearbeiten, Foto klein rechnen), Mishap.tsx (statt einer leeren Seite), pdf.ts (lädt PDF.js erst bei Bedarf). store.ts ist die einzige Datenquelle: bestätigter Stand plus Warteschlange. Backend ist austauschbar (live.ts echt, demo.ts nur für Entwurf und `npm run dev` ohne Server). Start.tsx (Anmelden, Einladung, Haushalt), links.ts (Titel und Zutaten im Hintergrund), keyboard.ts (Blätter bei offener Tastatur), Phone.tsx (Anleitung Startbildschirm und Teilen), install.ts (als App ablegen). food.tsx und bilder.svg (Lebensmittel), symbols.ts
- `docs` oberflaeche.md (Vorgabe), erweitern.md (neue Bereiche), plan.md, aufgaben.md (Reihenfolge), funktionen.md (Abnahme), bring-transfer.md, architektur.md, formate.md, sicherheit.md, planb.md (Server zu Hause)

## Unverhandelbar

1. Dauerhaft kostenlos: kein Dienst, der Zahlungsdaten verlangt. Keine eingebaute KI, kein KI-Schlüssel.
2. Bring!-Passwort nie speichern, nie loggen, nie an andere Stellen schicken.
3. Einträge anderer auf der Bring!-Liste nie überschreiben oder löschen. Nur ergänzen (" + …") oder gleiche Mengen zusammenzählen (1 und 1 wird 2, Wunsch vom 30.12.2026). Abhaken, Verschieben und Leeren nur, wenn es jemand antippt.
4. Erst als gesendet verbuchen, wenn Bring! es bestätigt hat. Fehler immer anzeigen.
5. Jede Änderung ist rückgängig zu machen und steht im Protokoll.
6. Der Haushalt ist die zentrale Einheit, nicht die Person.
7. Der Server glaubt dem Handy nichts: Tür, Herkunft, Mitgliedschaft und Rolle prüfen, Daten gegen model.ts, Größen begrenzen. Jeder neue Weg braucht dazu einen Test in scripts/server-test.ts.
8. Keine Geheimnisse und keine echten Zugangsdaten im Projekt, in Tests, Protokollen oder Ausgaben. Nie danach fragen, der Nutzer startet solche Befehle selbst.
9. Nur Name und Datum müssen für ein Gericht genügen. Nie Zutaten verlangen oder ihr Fehlen anmahnen.

## Arbeitsweise

- Einfach halten. Erst schauen, ob es im Kern schon existiert. Neue Abhängigkeit nur mit Begründung.
- Eine Aufgabe aus docs/aufgaben.md nach der anderen, danach dort abhaken und committen.
- Fehler im Kern: erst ein Test, der ihn zeigt, dann die Behebung.
- Vor jedem Commit `npm run build && npm test`, bei Änderungen am Server auch `npm run test:server`, bei Änderungen an Abläufen `npm run test:app`.
- Oberfläche: ruhig, Textlisten, eine Farbe. Antippen öffnet sofort alles. Symbole nur, wenn sie ohne Erklärung klar sind oder das Wort daneben steht. Auch für Senioren: gut lesbar, große Ziele, Wörter statt Rätsel. Nach jeder Änderung Bildschirmfoto in 360 px, hell und dunkel, dazu Schrift „sehr groß“, ansehen.
- Neues nach docs/erweitern.md, ohne den Server anzufassen.
- Sofort reagieren: erst lokal ändern, dann senden. Nie auf den Server warten, um etwas anzuzeigen. Ausnahme ist das Senden an Bring!.
- Text in der App: kurz, Du-Form, ohne Fachwörter. Meldungen sagen, was passiert ist und was hilft.
- SQL: Kleinbuchstaben, linksbündig, führende Kommas, Kommentare nur mit `--` und als Stichpunkt.
- Code kompakt und lesbar, `.ts`-Endung in Importen, keine enums und keine Parameter-Eigenschaften (Node führt TypeScript direkt aus).
