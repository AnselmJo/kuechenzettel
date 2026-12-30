# Oberfläche

**Diese Datei gilt.** Wo die App ihr widerspricht, gewinnt diese Datei.
Rein fürs Handy: eine Spalte, höchstens 480 px breit, auch am Notebook.

## Grundsätze

1. **Ruhig, aber nicht lieblos.** Woche und Rezepte sind Textlisten auf weißen Karten vor warmem Papier. Keine gezeichneten Teller, keine großen Bilder, keine bunten Flächen ohne Bedeutung.
2. **Antippen öffnet sofort alles.** Kein Zwischenblatt, kein zweites Symbol zum Weiterklicken.
3. **Ein Name genügt.** Meist wird nur mit Namen und Cookidoo-Links geplant. Zutaten sind ein Zusatz, nie Pflicht, und fehlende werden nicht angemahnt.
4. **Symbol nur, wenn es ohne Erklärung klar ist.** Sonst steht dort ein Wort oder das Wort daneben: ⏳ „noch 3 Tage“, ∞ „immer da“.
5. **Eine Farbe.** Grün für alles, was man antippt oder sendet. Rot nur für Löschen, Leeres und „dringend“, Gelb für „läuft bald ab“, Angebot und Jahreszeit.
6. **Alles hat einen Weg zurück.** Nach jeder Änderung kurz unten: was passiert ist und „Zurück“.
7. **Jeder kann es bedienen, auch Senioren** (Wunsch vom 30.12.2026). Große Schrift, große Flächen, klare Wörter. Was per Wischen oder langem Drücken geht, hat auch einen sichtbaren Weg: der Papierkorb im Gericht-Blatt, im Einkauf die Zeilenansicht mit Knopf je Artikel.

## Wie viele Tipps

| Handlung | Tipps |
|---|---|
| Gericht für einen Tag eintragen | Tag antippen, tippen, Eingabetaste |
| Ganze Woche eintragen | nach der Eingabetaste springt es zum nächsten freien Tag, Tastatur bleibt offen |
| Rezept lesen | 1 |
| Cookidoo öffnen | 1, „TM“ in der Zeile |
| Gericht aus der Woche löschen | lang nach rechts wischen |
| Ganze Einkaufsliste auf die Bring!-Liste | schreiben oder einfügen, 1 |
| Zutaten an Bring! | 2: durchgehen, senden |
| Artikel auf die Liste | tippen, Eingabetaste |
| Liste wechseln | 1 |
| Vorrat ändern | 1, plus oder minus |

## Rahmen

- **Oben:** links der Titel der Seite, rechts das **Zahnrad** (Einstellungen). Auf jeder Seite gleich. Sonst nichts.
- **Unten:** Woche, Rezepte, Plus, Einkauf, Vorrat. Symbol mit kleinem Namen darunter.
- **Plus:** Einfügen für alles. Weiß, von welcher Seite man kommt (`parseImport(text, { from })`): Auf Woche und Rezepte sind bloße Namen Gerichte, im Einkauf Artikel. Darüber steht, was erkannt wurde, ein Tipp ändert es (`as`): „3 Gerichte · doch Einkaufsliste?“ Der Knopf sagt, wohin es geht: Namen werden auf der Seite Rezepte zu Rezepten, sonst zu Ideen. Leer bietet das Blatt die Fragen für die eigene KI an
- Blätter kommen von unten, wegwischen schließt. **Ist die Tastatur offen, reicht das Blatt bis fast an den oberen Rand** und endet genau über der Tastatur.
- Ohne Verbindung steht oben eine Zeile. Geändert werden darf trotzdem, es geht später genau einmal raus.

## Woche

```
 Woche                                  ⚙
 ‹        29. Dez – 4. Jan             ›

 Di 29   Tomatensuppe
 Mi 30   Linsen-Lasagne                TM
         Feldsalat
 Do 31   Raclette
 Fr 1    Reste
 Sa 2    ｜ tippen …
 So 3    Pizza
 Mo 4

 Ideen                         Bearbeiten
 Kürbis-Curry   Quiche   +
 Wie wäre es mit …   Leere Tage füllen

                          [ 🛒 12 an Bring! ]
```

- Eine Karte je Tag. Heute hat einen grünen Tag, vergangene Tage sind grau. Leere Tage zeigen leise „+ Gericht“, die ganze Karte ist antippbar.
- Leerer Tag: Der Cursor steht direkt in der Zeile. Darunter höchstens fünf Vorschläge (`suggest`). Auch ein eingefügter Link geht (`readDish`): Seitentitel und Zutaten holt der Server im Hintergrund, bis dahin steht dort die Adresse. Das gilt auch beim Einfügen über das Plus. Ein selbst geänderter Name bleibt.
- Mehrere Gerichte am Tag stehen untereinander, der Gang erscheint als kleines Wort davor nur, wenn er vom Hauptgericht abweicht. Ein weiteres Gericht: im Gericht-Blatt oder über das kleine Plus, das bei angetippter Zeile erscheint.
- Wer kocht: kleines Profilbild rechts in der Zeile, nur wenn gesetzt.
- Rechts öffnet ein Tipp das Rezept: **„TM“ bei Cookidoo, `↗` bei allen anderen Seiten.** Buchstaben statt Logo, die Marken gehören anderen.
- **Lang nach rechts wischen löscht**, mit „Zurück“. Kurz wischen federt zurück.
- **Ideen gehören dem Haushalt:** hinzufügen, löschen, einplanen. Dazu Vorschläge aus eigenen Rezepten, lange nicht Gegessenem und bekannten Gerichten der Jahreszeit (`ideas.ts`), passend zur Ernährung. `✕` schlägt etwas nie wieder vor, abschaltbar in den Einstellungen.
- Der grüne Knopf unten rechts erscheint nur, wenn es Zutaten gibt, und öffnet „Vor dem Senden durchgehen“. Er zählt alles von heute bis zum Ende der gezeigten Woche. Ohne Zutaten keine leere Fläche und kein Hinweis.
- Verschieben: im Gericht-Blatt auf den Kalender mit Pfeil, dann den Tag in der Woche antippen. Ist er belegt, wird getauscht.

## Gericht (ein Blatt für Woche und Rezepte)

```
 Linsen-Lasagne                    ◯  ✕
 105 Min. · mittel · hat Saison: Lauch  ♥

 [        In Cookidoo öffnen  ↗       ]

 Zutaten                      −  6  +
 250 g   Rote Linsen
 200 g   Möhren
 …
 Zubereitung
 1. …

 Notiz …
 ─────────────────────────────────────
    ✓       📅→       🗑       ⋯
```

- Öffnet **in voller Höhe mit dem ganzen Rezept**, aus Woche, Ideen, Rezepten und Einkauf gleich.
- **Der Name ist ein Eingabefeld**, antippen und ändern.
- **Wer kocht** steht als Bild neben dem Titel, antippen öffnet die Auswahl.
- `✓` heißt gekocht, noch ein Tipp nimmt es zurück.
- **Verschieben und Löschen sind eigene Symbole** in der Fußzeile, nicht im Menü versteckt (Wunsch vom 30.12.2026). Löschen fragt nicht nach, „Zurück“ holt es wieder.
- **Favorit** ist ein kleines Herz am rechten Rand neben den Eckdaten, blass oder gefüllt. In der Rezeptliste sitzt es klein an der Ecke des Bildes.
- Nur ein Name: Titel, darunter leise „Link hinzufügen“ und „Zutaten hinzufügen“. Mehr nicht.
- Kein Foto im Kopf. Hat das Rezept eins, steht es klein (56 px) neben dem Titel.
- „Nicht einkaufen“ im Menü ⋯ nimmt die Zutaten dieses Gerichts heraus (`shop: false`). Dort auch: Bearbeiten, Duplizieren, Als Text kopieren, Nicht mehr vorschlagen.
- **Bearbeiten** ist ein Blatt mit Text: je Zeile eine Zutat, wie man sie selbst schreiben würde („2 Zwiebeln, gewürfelt“), darunter Schritte, Zeit, Schwierigkeit, Schlagwörter, Link und Foto. Der Name ändert sich weiter durch Antippen, der Gang im Menü.
- Aus den Rezepten geöffnet steht unten „Einplanen“, daneben Einkaufswagen (Zutaten an Bring!), Papierkorb und ⋯.
- Passt eine Zutat nicht zur Ernährung des Haushalts (`unsuitable`), steht oben eine Zeile: „Nicht vegetarisch: Speck“. Nur ein Hinweis, nie eine Sperre.

## Rezepte

```
 Rezepte                                ⚙
 ⌕ Suchen
 Favoriten   Schnell   Saison

 Kürbis-Curry                 30 Min.   ↗
 Linsen-Lasagne ♥            105 Min.  TM
 Tomatensuppe
```

- Eine Zeile je Rezept. Foto nur, wenn vorhanden, dann 40 px links. Gibt es kein einziges Foto, bleibt die Spalte weg.
- Reihenfolge: lange nicht gegessen zuerst, umschaltbar auf A bis Z.
- **Kein Filter „vegetarisch“**, solange der Haushalt vegetarisch isst. Das ist dann immer so.
- Auch reine Namen und Links sind Rezepte. „Saison“ öffnet den Kalender mit Monatsleiste, als Liste mit kleinen Bildern.

## Einkauf

```
 Einkauf                                ⚙
 Zuhause 12   Drogerie 3   Baumarkt   ✎

 ＋ Was fehlt?
 Ganze Liste schreiben

 Neu aus der Woche                  8  ›

 🧅 Zwiebeln      🥛 Milch       🍞 Brot
    3 + 2 rot        1 l
 …
                       Verlauf   Teilen  ⋯
```

- **Listen** als Reiter oben, ein Tipp wechselt, Zahl der offenen Artikel dahinter. `✎` öffnet „Listen verwalten“.
- Kacheln mit kleinem Bild (28 px), Name, Menge. Antippen hakt ab, lange drücken öffnet Details: Name, Menge, Markierung, auf andere Liste verschieben, „Immer auf diese Liste“. In den Einstellungen auch als Zeilen statt Kacheln, dann mit sichtbarem Knopf für die Details.
- **Name ändern:** Bring! kennt kein Umbenennen, deshalb kommt der alte Artikel weg und der neue dazu, in einem Schritt und mit „Zurück“. Steht der neue Name schon auf der Liste, bleibt dessen Text stehen und unserer kommt dahinter.
- **Markierungen wie in Bring!:** Dringend, Angebot, Wenn’s passt. Auf der Liste nur ein kleines Zeichen in der Ecke, beim Auswählen Zeichen und Wort in einer Zeile. Mehrere zugleich, mit „Immer so markieren“ fest je Artikel, beim Schreiben einer Liste für alle auf einmal.
- **Ganze Liste schreiben:** je Zeile ein Artikel. Was schon auf der Bring!-Liste steht, wird zusammengezählt (`Tomatenmark 1` und `Tomatenmark 1` wird `2`), das steht vorher in der Vorschau.
- „Neu aus der Woche“ ist eine Zeile mit Zahl und öffnet „Vor dem Senden durchgehen“ für 7 Tage. Ist nichts geplant, ist die Zeile weg.
- **Der Verlauf ist nur hier.** Gebündelt je Person und Rutsch, wie in `bundles.ts`, zusammen mit dem, was andere direkt in Bring! ändern. Erkennt die App nicht, wer das war, steht dort „Jemand“.
- **Nach dem Einkauf** erscheint die Zeile „5 gekauft, in den Vorrat?“, aber nur, wenn etwas dabei ist, das ihr im Vorrat führt. Angehakt ist, was dort schon steht, gerechnet in ganzen Packungen. Einmal beantwortet, ist bis zur nächsten Übergabe Ruhe.

### Vor dem Senden durchgehen

```
 Was wird gebraucht?                    ✕
 Haken weg bei allem, was noch da ist.
 Tage ab heute                  −  7  +

 ☑ 🥔 Kartoffeln                    1 kg
      Ofengemüse, Suppe
 ☐ 🧅 Zwiebeln                         5
      Curry, Suppe
 Wohl im Haus
 ☐ 🍚 Reis                         300 g
      750 g im Vorrat

 [            1 an Bring!             ]
```

- **Steht immer vor dem Senden** (Wunsch vom 30.12.2026), aus Woche, Einkauf, Rezept und Vorrat dasselbe Blatt. Niemand führt seinen Vorrat vollständig, deshalb geht man die Liste kurz durch.
- **Eine Liste für die ganze Planung, nicht je Gericht:** jede Zutat steht einmal da, über alle Gerichte zusammengezählt, die Gerichte klein darunter.
- **Abgewähltes heißt „haben wir noch“** und kommt für diese Tage nicht wieder, auch wenn ein Gericht dazukommt. Für spätere Tage wird neu gefragt, dann nur mit deren Menge. Es gilt sofort auf allen Handys, steht im Verlauf und lässt sich wieder anhaken.
- Was laut Vorrat oder Grundzutaten da ist, steht ohne Haken unten. Ein Haken dort gilt nur für dieses Mal.
- Zeilen springen beim Antippen nicht. Ohne Haken heißt der Knopf „Fertig“.
- Rechts steht nur die Menge, Zusätze wie „festkochend“ stehen klein bei den Gerichten. Passen Name und Menge nicht nebeneinander, rutscht die Menge darunter.
- Nicht davor: ein einzeln getippter Artikel und „Ganze Liste schreiben“, dort hat man die Auswahl schon vor sich.

### Listen verwalten

- Alle eigenen Bring!-Listen, **neue sind von selbst dabei**. Schalter zum Ausblenden, Reihenfolge ziehen, eine ist die Hauptliste für die Wochenzutaten.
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
3. **Einkauf:** Listen verwalten, Gericht im Untertitel, nie einkaufen
4. **Vorrat:** nutzen oder ausblenden, Ablauf anzeigen, Bilder und Symbole zeigen
5. **Aussehen:** Schrift normal, groß, sehr groß. Automatisch, hell, dunkel. Startseite
6. **Konto:** Bring! verbunden als …, neu verbinden, trennen, abmelden, überall abmelden
7. **Daten:** Sicherung laden, einspielen, Konto löschen, Haushalt löschen (mit Eintippen des Namens)

## Erster Start

1. **Kurze Vorstellung:** drei Zeilen, was die App tut, ein Knopf „Los geht’s“. Mit Einladung steht dort gleich der Haushalt und „Mit Bring! mitmachen“ oder „Ohne Bring!-Konto mitmachen“. Wer auf diesem Handy schon angemeldet war, sieht sie nicht noch einmal.
2. Einladungslink oder Hauscode, dann Bring!-Anmeldung. Darunter ein Satz: Das Passwort wird nicht gespeichert.
3. Liste wählen, Ernährung wählen. Fertig, die Woche ist offen und der Cursor steht auf heute.

## Aus anderen Apps teilen

Ein geteilter Link zu Cookidoo kommt ohne Rückfrage auf den **nächsten freien Tag**, die Woche springt dorthin, „Zurück“ nimmt es weg. **Den Namen gibt immer die Rezeptseite**, nie der Satz, den Cookidoo je nach Sprache davorsetzt („Schau dir dieses köstliche Rezept an …“, Rückmeldung vom 30.12.2026). Nur wenn die Seite nicht lesbar ist, nimmt das Einfügen-Blatt den Namen aus dem Text, ohne den Satz. Was schon mit Satz gespeichert ist, berichtigt sich beim nächsten Start. Alles andere (andere Seiten, Sammlungen, selbst Angelegtes bei Cookidoo, mehrere Links, Text, Liste) öffnet das Einfügen-Blatt.
Android: Teilen-Menü der installierten App. **Das geht nur, wenn Chrome sie installiert hat** (auf Samsung-Handys auch Samsung Internet). Ecosia, Firefox, Edge, Brave und andere legen nur eine Verknüpfung ab, die im Teilen-Menü fehlt (Rückmeldung vom 30.12.2026). Die App erkennt das und sagt es, in Chrome bietet sie „Jetzt installieren“ an. iPhone: ein Kurzbefehl, einmal eingerichtet. Die Anleitung steht unter „Startbildschirm und Teilen“, erreichbar aus Einstellungen, Rezepten und Einfügen.
Führt eine fremde Webseite auf `/teilen`, wird erst gefragt. Sonst könnte ein Link irgendwo im Netz euch etwas in die Woche setzen.

Der Hinweis „als App ablegen“ steht einmal in der Woche, sobald etwas geplant ist, und nur im Handy-Browser. Weggetippt kommt er nicht wieder.

**PDF und Foto** stehen im leeren Einfügen-Blatt. Ein PDF liest das Handy selbst. Ein Foto geht über das Teilen-Menü an die eigene KI, die passende Frage ist dann schon kopiert. Eine KI ist nicht eingebaut.

## Farben und Schrift

Stehen in `src/web/styles.css`, Kontraste sind geprüft: Schrift auf dem Grund ab 7, Schrift auf Farbflächen ab 4,5, hell und dunkel.
Grün `#1b7046`, Papier `#f6f3ea`, Karte `#ffffff`, Schrift `#17261d`. Dunkel: `#26794f`, `#101612`, `#1a231d`, `#f0f6f1`.
Eine Schrift (Figtree). Oleo Script entfällt außer im Namen auf der Anmeldeseite. Grundgröße 17, wahlweise 20 oder 24 (18 war dem Nutzer etwas zu groß, 30.12.2026), Nebensachen nie unter 14. Die Schrift wächst, die Abstände bleiben.
Angelehnt an die Ruhe und Bedienung von Bring!, aber mit eigenen Farben, Formen und Bildern. Keine Bilder, Symbole oder Logos von Bring! oder Cookidoo übernehmen.

## Maße

Ziele ab 44 px, Hauptknöpfe und Eingaben 48 px, Eingaben nie unter 16 px Schrift (sonst zoomt das iPhone), Meldungen und schwebende Knöpfe nur so breit wie ihr Text, geprüft auf 360 px, hell und dunkel, dazu in der größten Schrift. Bewegung nur als Antwort auf einen Tipp. Jeder Knopf ohne Text braucht ein `aria-label`.
