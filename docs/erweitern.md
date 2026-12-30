# Erweitern

Neues soll dazukommen können, ohne Bestehendes umzubauen. Jede Erweiterung nutzt dieselben fünf Stellen:

| Schritt | Datei | Was |
|---|---|---|
| 1 | `src/core/model.ts` | neuer Bereich mit erlaubten Feldern. Ändern mehrere zugleich dieselbe Sammlung, bekommt jeder Eintrag sein eigenes Feld, wie `have:Zwiebeln` in settings.ts. Danach funktionieren Abgleich, Verlauf, Rückgängig, Offline und Sicherung von selbst |
| 2 | `src/core/<name>.ts` | die Logik, rein und mit Test |
| 3 | `src/core/settings.ts` | falls nötig eine Einstellung, eine Zeile. Die Maske entsteht daraus |
| 4 | `src/web/<Name>.tsx` | die Seite oder das Blatt, liest nur aus dem Speicher |
| 5 | `src/web/bereiche.ts` | anmelden: Name, Symbol, Seite, zugehöriger Schalter |

`bereiche.ts` ist eine Liste. Die Leiste unten entsteht daraus und zeigt höchstens vier Bereiche plus Einfügen, weitere stehen unter „Mehr“ in den Einstellungen.

## Regeln

- Der Server wird für einen neuen Bereich **nicht** angefasst. Muss er doch, ist es meist zu kompliziert gedacht.
- Felder nur hinzufügen, nie umdeuten. Ein Feld, das wegfällt, bleibt im Modell erlaubt, sonst scheitern alte Sicherungen.
- Alles Neue ist abschaltbar oder unsichtbar, solange man es nicht nutzt.
- Neue Textarten beim Einfügen: eine eigene Art in `ImportResult` und ein Zweig in `parseImport`, dazu Beispiele in formate.md und Tests.

## Beispiel: Gefrierfach

`freezer: { name: text(120), portions: number(0, 99), frozen: day, recipeId: id }` in model.ts, `freezer.ts` mit „älteste zuerst“, eine Seite mit Liste, ein Eintrag in `bereiche.ts`, ein Schalter in `settings.ts`. Fertig.

## Ideen für später

Nicht bauen, bevor jemand danach fragt:

- Gericht wiederholen („freitags Pizza“), letzte Woche übernehmen
- Woche als Text oder Bild in den Familienchat teilen
- Gefrierfach und Vorkochen
- Hinweis an die anderen über Bring! („Einkauf geändert“)
- Kalender-Abo der Woche für den Handykalender
- Feste Reihenfolge der Artikel je Laden
- Andere Einkaufslisten als Bring!: gleiche Schnittstelle wie `Bring` in client.ts
