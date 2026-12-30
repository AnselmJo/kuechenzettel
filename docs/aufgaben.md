# Aufgaben

Der Reihe nach. „Fertig, wenn“ ist die Abnahme. Danach abhaken und committen.

## Phase 0: Bring! bestätigen

- [x] **0.1 Erster Vorabtest** (29.12.2026): Anmelden, Listen, Mitglieder, Profilbild, Artikelkatalog und Cookidoo funktionieren mit echtem Konto. Eigene Einträge wurden nicht wiedererkannt, weil Bring! je nach gemeldeter App ein anderes Format schickt. Behoben, die Attrappe verhält sich jetzt genauso (bring-transfer.md).
- [x] **0.2 Zweiter Vorabtest** (29.12.2026): alles ✓. Eigene Kennung bleibt erhalten, 200 Artikel gehen in zwei Anfragen, `BATCH` bleibt bei 100. Zwei Beobachtungen führten zu Fehlern im Abgleich, beide behoben und mit Test:
  - Derselbe Artikel kann zweimal auf der Liste stehen. Bisher zählte nur die erste Kachel, die eigene wurde dann übersehen
  - Bring! behält 191 Zeichen je Untertitel. Längere kürzen wir selbst, und an langen fremden Text wird nichts mehr angehängt, das abgeschnitten würde
  - Sieben Artikel im Grundstock ergänzt

## Phase 1: Oberfläche vereinfachen (noch mit Beispieldaten)

Vorgabe ist oberflaeche.md. Nach jeder Aufgabe Bildschirmfotos in 360 px, hell und dunkel, ansehen und mit der Vorgabe vergleichen.

- [x] **1.1 Rahmen:** `bereiche.ts` als Liste, Leiste unten mit Namen, Titel und Zahnrad oben. Personen und Uhr raus.
- [x] **1.2 Woche als Liste:** direkt in der Zeile tippen, Vorschläge, Eingabetaste springt weiter, Link einfügen.
  Fertig, wenn man sieben Gerichte in einem Zug eintippt, ohne die Tastatur zu verlassen.
- [x] **1.3 Gericht-Blatt:** ein Baustein für alle Seiten, öffnet sofort das ganze Rezept. Nur Name, nur Link und volles Rezept sehen alle ordentlich aus.
- [x] **1.4 Rezepte als Liste** mit Suche, drei Filtern, Saison.
- [x] **1.5 Einkauf:** Reiter für Listen, „Neu aus der Woche“ zugeklappt, Verlauf nur hier. Senden verteilt über `splitByList`, „Zurück“ nimmt alle Teile zurück.
- [x] **1.6 Listen verwalten.**
- [x] **1.7 Vorrat als Liste** mit kleinen Symbolen, immer mit Wort daneben, abschaltbar.
- [x] **1.8 Einstellungen** aus `settings.ts` erzeugt, dazu Wir, Konto, Daten.
- [x] **1.9 Einfügen:** zeigt, was erkannt wurde, ein Tipp ändert die Art. „Rezept: Tomatensuppe“ wird ein Gericht.
- [x] **1.10 Aufräumen:** Teller, Ringe, ungenutzte Bilder und Symbole entfernen.
  Fertig, wenn die App unter 350 KB JavaScript liegt und `npm run build` keine Warnung zeigt.
  Gemessen: 347 KB beim Start, davon 220 KB React. Fünf seltene Blätter (23 KB) kommen direkt danach, Beispieldaten (17 KB) fallen mit 2.4 weg.

## Rückmeldung zu Phase 1 (30.12.2026)

Alles in oberflaeche.md nachgetragen.

- [x] **Woche:** „TM“ für Cookidoo, Seitentitel statt Adresse, Person neben dem Titel, Häkchen statt „Gekocht“, Name direkt änderbar, lang wischen löscht.
- [x] **Einkauf:** neue Listen von selbst dabei, Markierungen (dringend, Angebot, wenn’s passt) mit fester Vorgabe je Artikel und für alle auf einmal, geschriebene Liste wird mit der Bring!-Liste zusammengezählt.
- [x] **Ideen je Haushalt:** hinzufügen, löschen, automatische Vorschläge.
- [x] **Lesbarkeit:** größere Schrift in drei Stufen, stärkere Kontraste, Karten, Bilder und Farben überarbeitet.
- [x] **Blätter bei offener Tastatur** bis fast an den oberen Rand. Mit nachgestellter Tastatur gemessen, am echten Handy noch ansehen.
- [x] **Markierungen am echten Konto bestätigen** (Nutzer, 30.12.2026).
- [ ] **Andere Lebensmittelbilder:** bisher kein besseres freies Paket gefunden, die von Bring! dürfen wir nicht nehmen.

## Phase 2: Echt verbinden

- [x] **2.1 GitHub:** erst privat anlegen, Prüf-Ablauf grün, prüfen dass keine Zugangsdaten im Verlauf sind, dann öffentlich. Öffentlich seit 30.12.2026, GitHub sucht nach Geheimnissen und lehnt sie beim Hochladen ab.
  Privat angelegt am 30.12.2026, Verlauf ohne Zugangsdaten und ohne private Adressen. Öffentlich erst nach einem Ja des Nutzers.
- [x] **2.2 Cloudflare** (Nutzer, 30.12.2026): Konto ohne Zahlungsdaten, Zwei-Faktor an, veröffentlichen, `SECRET` und `HAUSCODE` setzen (README).
  Fertig, wenn die Anmeldung von dort klappt. Vom Nutzer am echten Konto bestätigt. Blockt Bring! Anfragen von Cloudflare, ist Plan B dran (Aufgabe 5.4).
- [x] **2.3 Anmelden und Haushalt:** Hauscode oder Einladung, Bring!, Liste, Ernährung. Einladungsseite `/einladung#…`. Das Geheimnis nach dem Lesen aus der Adresse entfernen.
- [x] **2.4 live.ts:** `Backend` aus store.ts gegen den Server, `/live` verbinden, bei Abbruch mit `since` neu verbinden. Bei `gone` lokale Daten löschen und zur Anmeldung.
  Fertig, wenn zwei Browser dieselbe Woche sehen und Änderungen sofort erscheinen.
- [x] **2.5 Warteschlange:** `push` hält Änderungen mit opId, bis der Server sie bestätigt. `error` mit opId: verwerfen, zurückrollen, melden. Nicht endlos wiederholen.
  Fertig, wenn Änderungen aus dem Funkloch genau einmal ankommen.
- [x] **2.6 Senden:** anbinden, Artikelkatalog laden. Antwort 412 (anderes Handy war schneller): Stand holen, neu rechnen, einmal von selbst wiederholen. 409: Blatt „Bring! neu verbinden“, danach geht es ohne neue Eingabe weiter.
- [x] **2.7 Abhaken, Liste leeren, Verschieben zwischen Listen** auf der echten Liste. Dafür fehlt im Server ein Weg, der wie `send` arbeitet: nacheinander, mit Rückweg, nur bekannte Kennungen.
- [x] **2.8 Link im Hintergrund:** Titel und Zutaten nachladen. Klappt es nicht, bleibt still der Link.
- [x] **2.9 Durchgehender Test** im Browser gegen `wrangler dev` und Attrappe: anmelden, planen, senden, zurück, zweites Handy. Als `npm run test:app`.

## Rückmeldung zu Phase 2 (30.12.2026)

- [x] **Gericht-Blatt:** Löschen und Verschieben als eigene Symbole, Favorit als kleines Herz am Rand.
- [x] **Aus Cookidoo teilen:** landet am nächsten freien Tag, Anleitung für iPhone und Android in der App.
- [x] **Artikel auf der Einkaufsliste umbenennen**, mit Rückweg.
- [x] **Kurze Vorstellung** vor der Anmeldung.
- [x] **Sicherheit noch einmal durchgesehen**, gefundene Lücken geschlossen und mit Tests belegt (sicherheit.md, „Durchsicht vom 30.12.2026“).

## Rückmeldung aus dem Alltag (30.12.2026)

- [x] **Vor dem Senden durchgehen** und abwählen, was noch da ist. Eine Liste für die ganze Planung, die App merkt es sich für diese Tage (`have` in den Einstellungen des Haushalts, `Check.tsx`).
- [x] **Etwas kleiner:** Schrift, Knöpfe, Meldungen, die grüne Leiste in der Woche.
- [x] **Markierungen ruhiger:** ein kleines Zeichen in der Ecke, Auswahl in einer Zeile.

## Phase 3: Überall und offline

- [ ] **3.1 Offline:** Stand in IndexedDB, Oberfläche per Service Worker. Beim Abmelden und bei `gone` alles löschen.
  Fertig, wenn die App im Flugmodus startet, die Woche zeigt und Änderungen später ankommen.
- [x] **3.2 Installieren:** Hinweis mit zwei Schritten, nur einmal. Steht in der Woche, sobald etwas geplant ist, und nur im Browser. Führt zur Anleitung (30.12.2026).
- [ ] **3.3 Teilen:** Android über das Teilen-Menü, iPhone über einen Kurzbefehl, Anleitung in der App. Gebaut und im Browser geprüft. Android mit Cookidoo klappt am echten Handy, wenn Chrome die App installiert hat (30.12.2026). Texte aus ChatGPT, WhatsApp und dem Browser sind im Test (30.12.2026). Offen: am echten iPhone probieren.
- [x] **3.4 PDF und Foto:** PDF-Text im Handy lesen (pdf.js erst bei Bedarf). Foto mit fertiger Anweisung an die KI-App teilen. PDF.js lädt erst, wenn jemand ein PDF wählt. Zwei Spalten werden erkannt.

## Phase 4: Komplett

- [x] **4.1 Rezept bearbeiten:** ein Textfeld für Zutaten, Schlagwörter, Zeit, Gang, Foto (höchstens 300 KB). Blatt „Bearbeiten“ im Menü des Gerichts. Der Gang bleibt im Menü.
- [x] **4.2 Nach dem Einkauf:** „5 gekauft, in den Vorrat?“ (`restock` in pantry.ts). Fragt nur, wenn etwas dabei ist, das im Vorrat geführt wird, und nur einmal je Übergabe.
- [x] **4.3 Verlauf aus Bring!** mit dem eigenen mischen, eigene Übergaben nicht doppelt.
- [x] **4.4 Gäste senden** über den offiziellen Import. Mengen wie „1,5 kg“ mit Brings echtem Leser prüfen. „1,5 l“ liest Bring! richtig, „1 Zehe Knoblauch“ nicht, deshalb steht die Zehe hinter dem Namen.
- [x] **4.5 Ernährungshinweis** bei neuen Rezepten. Steht beim Einfügen und als Meldung, wenn ein Link seine Zutaten verrät.

## Phase 5: Härten und veröffentlichen

- [x] **5.1 Sicherheit:** `/security-review`, Liste in sicherheit.md einzeln am echten Server nachprüfen. Zwei unabhängige Durchsichten, alle Funde behoben (30.12.2026).
- [x] **5.2 Bedienbarkeit:** Vorlesefunktion, große Schrift, Kontraste. Tempo auf dem Handy gegen die Ziele in bring-transfer.md. 26 Ansichten hell und dunkel mit axe geprüft: keine Fehler bei Kontrast und Vorlesen (30.12.2026). Tempo nachgestellt mit gebremstem Prozessor und 4G: erster Besuch 0,9 s, erneut 0,5 s, jedes Blatt unter 0,1 s (vorher 0,9 s beim ersten Mal).
- [ ] **5.3 Anleitung für andere:** README mit Bildern, von jemandem ohne Vorwissen nachbauen lassen. README hat Bilder und den Ablauf (30.12.2026). Offen: der Versuch mit jemandem ohne Vorwissen.
- [ ] **5.4 Plan B:** denselben Server auf dem Raspberry Pi starten, Sicherung einspielen. Anleitung in planb.md, auf dem Mac mit Caddy und https durchgespielt samt Sicherung. Auf dem Raspberry Pi selbst noch nicht.
- [x] **5.5 Saisondaten** gegen den Kalender des Bundeszentrums für Ernährung prüfen. Neun Einträge geändert. Übernommen ist nur, was dort und bei der Verbraucherzentrale gleich steht.
