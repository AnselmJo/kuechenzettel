# Oberfläche

**Diese Datei gilt.** Der Entwurf in `src/web` zeigt, dass die Abläufe funktionieren, sieht aber noch anders aus. Wo beide sich widersprechen, gewinnt diese Datei.
Rein fürs Handy: eine Spalte, höchstens 480 px breit, auch am Notebook.

## Grundsätze

1. **Ruhig.** Woche und Rezepte sind einfache Textlisten. Keine gezeichneten Teller, keine großen Bilder, keine bunten Karten.
2. **Antippen öffnet sofort alles.** Kein Zwischenblatt, kein zweites Symbol zum Weiterklicken.
3. **Ein Name genügt.** Meist wird nur mit Namen und Cookidoo-Links geplant. Zutaten sind ein Zusatz, nie Pflicht, und fehlende werden nicht angemahnt.
4. **Symbol nur, wenn es ohne Erklärung klar ist.** Sonst steht dort ein Wort oder das Wort daneben: ⏳ „noch 3 Tage“, ∞ „immer da“.
5. **Eine Farbe.** Grün für alles, was man antippt oder sendet. Rot nur für Löschen und Leeres, Ocker für „läuft bald ab“.
6. **Alles hat einen Weg zurück.** Nach jeder Änderung kurz unten: was passiert ist und „Zurück“.

## Wie viele Tipps

| Handlung | Tipps |
|---|---|
| Gericht für einen Tag eintragen | Tag antippen, tippen, Eingabetaste |
| Ganze Woche eintragen | nach der Eingabetaste springt es zum nächsten freien Tag, Tastatur bleibt offen |
| Rezept lesen | 1 |
| Cookidoo öffnen | 1, Pfeil in der Zeile |
| Zutaten an Bring! | 1 |
| Artikel auf die Liste | tippen, Eingabetaste |
| Liste wechseln | 1 |
| Vorrat ändern | 1, plus oder minus |

## Rahmen

- **Oben:** links der Titel der Seite, rechts das **Zahnrad** (Einstellungen). Auf jeder Seite gleich. Sonst nichts.
- **Unten:** Woche, Rezepte, Plus, Einkauf, Vorrat. Symbol mit kleinem Namen darunter.
- **Plus:** Einfügen für alles. Weiß, von welcher Seite man kommt (`parseImport(text, { from })`): Auf Woche und Rezepte sind bloße Namen Gerichte, im Einkauf Artikel. Darüber steht, was erkannt wurde, ein Tipp ändert es (`as`): „3 Gerichte · doch Einkaufsliste?“
- Blätter kommen von unten, wegwischen schließt.

## Woche

```
 Woche                                  ⚙
 ‹        29. Dez – 4. Jan             ›

 Di 29   Tomatensuppe
 Mi 30   Linsen-Lasagne                 ↗
         Feldsalat
 Do 31   Raclette
 Fr 1    Reste
 Sa 2    ｜ tippen …
 So 3    Pizza
 Mo 4

 Ideen   Kürbis-Curry   Quiche   +      Leere Tage füllen

 [        12 Zutaten an Bring!        ]
```

- Heute ist fett mit grünem Tag, vergangene Tage sind grau. Leere Tage sind einfach leer, die ganze Zeile ist antippbar.
- Leerer Tag: Der Cursor steht direkt in der Zeile. Darunter höchstens fünf Vorschläge (`suggest`). Auch ein eingefügter Link geht (`readDish`): Titel und Zutaten holt der Server im Hintergrund.
- Mehrere Gerichte am Tag stehen untereinander, der Gang erscheint als kleines Wort davor nur, wenn er vom Hauptgericht abweicht. Ein weiteres Gericht: im Gericht-Blatt oder über das kleine Plus, das bei angetippter Zeile erscheint.
- Wer kocht: kleines Profilbild rechts in der Zeile, nur wenn gesetzt.
- `↗` nur bei Gerichten mit Link, öffnet direkt.
- Der grüne Knopf erscheint nur, wenn es Zutaten gibt. Ohne Zutaten keine leere Fläche und kein Hinweis.
- Verschieben: Im Gericht-Blatt „Verschieben“, dann den Tag in der Woche antippen. Ist er belegt, wird getauscht.

## Gericht (ein Blatt für Woche und Rezepte)

```
 Linsen-Lasagne                       ♡  ✕
 105 Min. · mittel · hat Saison: Lauch

 [        In Cookidoo öffnen  ↗       ]

 Zutaten                      −  6  +
 250 g   Rote Linsen
 200 g   Möhren
 …
 Zubereitung
 1. …

 Notiz …
 ─────────────────────────────────────
 Verschieben   Kocht: ◯◯   Gekocht   ⋯
```

- Öffnet **in voller Höhe mit dem ganzen Rezept**, aus Woche, Ideen, Rezepten und Einkauf gleich.
- Nur ein Name: Titel, darunter leise „Link hinzufügen“ und „Zutaten hinzufügen“. Mehr nicht.
- Kein Foto im Kopf. Hat das Rezept eins, steht es klein (56 px) neben dem Titel.
- „Nicht einkaufen“ im Menü ⋯ nimmt die Zutaten dieses Gerichts heraus (`shop: false`). Dort auch: Bearbeiten, Duplizieren, Als Text kopieren, Nicht mehr vorschlagen, Entfernen.
- Aus den Rezepten geöffnet steht unten „Einplanen“ und „An Bring!“.
- Passt eine Zutat nicht zur Ernährung des Haushalts (`unsuitable`), steht oben eine Zeile: „Nicht vegetarisch: Speck“. Nur ein Hinweis, nie eine Sperre.

## Rezepte

```
 Rezepte                                ⚙
 ⌕ Suchen
 Favoriten   Schnell   Saison

 Kürbis-Curry                 30 Min.   ↗
 Linsen-Lasagne          ♥   105 Min.   ↗
 Tomatensuppe
```

- Eine Zeile je Rezept. Foto nur, wenn vorhanden, dann 40 px links. Gibt es kein einziges Foto, bleibt die Spalte weg.
- Reihenfolge: lange nicht gegessen zuerst, umschaltbar auf A bis Z.
- **Kein Filter „vegetarisch“**, solange der Haushalt vegetarisch isst. Das ist dann immer so.
- Auch reine Namen und Links sind Rezepte. „Saison“ öffnet den Kalender mit Monatsleiste, wie im Entwurf, aber als Liste mit kleinen Bildern.

## Einkauf

```
 Einkauf                                ⚙
 Zuhause 12   Drogerie 3   Baumarkt   ✎

 ＋ Was fehlt?                          📋

 Neu aus der Woche                  8  ›
 [            8 an Bring!             ]

 🧅 Zwiebeln      🥛 Milch       🍞 Brot
    3 + 2 rot        1 l
 …
                       Verlauf   Teilen  ⋯
```

- **Listen** als Reiter oben, ein Tipp wechselt, Zahl der offenen Artikel dahinter. `✎` öffnet „Listen verwalten“.
- Kacheln mit kleinem Bild (28 px), Name, Menge. Antippen hakt ab, lange drücken öffnet Details: Menge ändern, auf andere Liste verschieben, „Immer auf diese Liste“.
- „Neu aus der Woche“ zugeklappt mit Zahl. Aufklappen zeigt die Auswahl mit Haken, den Zeitraum (Start: 7 Tage) und was im Haus ist. Gibt es nichts Neues, ist die Zeile weg.
- **Der Verlauf ist nur hier.** Gebündelt je Person und Rutsch, wie in `bundles.ts`, zusammen mit dem, was andere direkt in Bring! ändern.

### Listen verwalten

- Alle eigenen Bring!-Listen mit Schalter „in der App zeigen“, Reihenfolge ziehen, eine ist die Hauptliste für die Wochenzutaten.
- Artikel mit fester Liste: Übersicht zum Ändern. Gesendet wird automatisch auf mehrere Listen verteilt (`splitByList`).
- Neue Listen legt man in Bring! an, sie erscheinen von selbst. Einen Weg zum Anlegen kennen die Bibliotheken nicht, deshalb kein Knopf dafür.

## Vorrat

```
 Vorrat                                 ⚙
 ＋ Reis 1 kg

 Bald verbrauchen
 🧀 Parmesan                   −  80 g  +
    ⏳ noch 3 Tage

 Fehlt                   [ 2 an Bring! ]
 🥥 Kokosmilch                 − 0 Dosen +
 🥛 Milch                      − 500 ml +
    🛒 auf der Liste

 Da
 🍚 Reis                       − 750 g  +
 🧂 Currypulver                ∞ immer da
```

- Zeilen statt Kacheln, keine Ringe. **Kleine Bilder und Zeichen ja, aber nie ohne Wort daneben** (Wunsch vom 29.12.2026). Ein Schalter in den Einstellungen blendet sie auf diesem Handy aus.
- Jeder Vorrat steht genau einmal da: erst was fehlt, sonst was bald weg muss, sonst unter „Da“.
- „immer da“ heißt: wird nie gekauft und braucht keine Menge.
- Was schon auf einer Bring!-Liste steht, wird nicht noch einmal gesendet.
- Ab wann etwas bald abläuft, steht in den Einstellungen (Start: 3 Tage vorher).
- Antippen: immer da, Menge, Mindestbestand, haltbar bis, löschen. Dieselben Zeichen wie in der Liste, Mengen auch zum Eintippen.

## Einstellungen (Zahnrad)

Eine Seite, Gruppen untereinander. Die Zeilen entstehen aus `settings.ts`, nicht von Hand.

1. **Wir:** Profilbilder, antippen zeigt Name, Rolle, entfernen. Einladen, Einladungen zurückziehen. Name des Haushalts
2. **Essen:** Ernährung, übliche Portionen, Woche beginnt heute oder montags, Saison
3. **Einkauf:** Listen verwalten, sofort senden oder erst Vorschau, Gericht im Untertitel, nie einkaufen
4. **Vorrat:** nutzen oder ausblenden, Ablauf anzeigen, Bilder und Symbole zeigen
5. **Aussehen:** automatisch, hell, dunkel. Startseite
6. **Konto:** Bring! verbunden als …, neu verbinden, trennen, abmelden, überall abmelden
7. **Daten:** Sicherung laden, einspielen, Konto löschen, Haushalt löschen (mit Eintippen des Namens)

## Erster Start

1. Einladungslink oder Hauscode, dann Bring!-Anmeldung. Darunter ein Satz: Das Passwort wird nicht gespeichert.
2. Liste wählen, Ernährung wählen. Fertig, die Woche ist offen und der Cursor steht auf heute.

## Farben und Schrift

Stehen in `src/web/styles.css`, Kontraste sind geprüft: weiße Schrift auf Grün, Grau auf Kachel, hell und dunkel ab 4,5.
Grundton `#1f7a4d`, Kachel `#eef4ef`, Schrift `#14241b`. Dunkel: `#268053`, `#1a2a21`, `#eaf4ed`.
Eine Schrift (Figtree). Oleo Script entfällt außer im Namen auf der Anmeldeseite. Titel 28, Zeilen 17, Nebensachen 14.
Angelehnt an die Ruhe und Bedienung von Bring!, aber mit eigenen Farben, Formen und Bildern. Keine Bilder, Symbole oder Logos von Bring! oder Cookidoo übernehmen.

## Maße

Ziele ab 44 px, Eingaben ab 16 px Schrift, geprüft auf 360 und 390 px, hell und dunkel. Bewegung nur als Antwort auf einen Tipp. Jeder Knopf ohne Text braucht ein `aria-label`.

## Was aus dem Entwurf wegfällt

`Plate`, `tint` und die Kartenraster in Week.tsx und Recipes.tsx, `Ring` in Pantry.tsx, die Personen und die Uhr in der Kopfzeile, das Zwischenblatt für den Tag. Mit den Tellern entfallen auch die meisten Bilder, das macht die App spürbar kleiner.
