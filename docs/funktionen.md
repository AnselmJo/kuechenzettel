# Funktionen und Abnahme

Alles gehört zu Version 1. **Kern ja** heißt: Logik oder Server fertig und getestet. Die letzte Spalte nennt die Aufgabe, in der es in der echten App bedienbar wird.

## Woche

| Funktion | Fertig, wenn | Kern | Aufgabe |
|---|---|---|---|
| Gericht nur mit Namen planen | Tag antippen, tippen, Eingabetaste. Kein Hinweis auf fehlende Zutaten | ja | 1.2 |
| Ganze Woche in einem Zug | Eingabetaste springt zum nächsten freien Tag | – | 1.2 |
| Vorschläge beim Tippen | Rezepte und alles schon einmal Geplante | ja | 1.2 |
| Nur ein Cookidoo-Link | Titel und Zutaten kommen von selbst, sonst bleibt der Link | ja | 1.2, 2.8 |
| Direkt in Cookidoo öffnen | ein Tipp auf „TM“, bei anderen Seiten auf den Pfeil | ja | 1.2, 3.3 |
| Aus der Woche löschen | lang nach rechts wischen oder im Menü, rückgängig | ja | Rückmeldung |
| Antippen öffnet das ganze Rezept | ein Tipp, kein Zwischenblatt | – | 1.3 |
| Mehrere Wochen voraus, beginnt heute oder montags | blättern, heute hervorgehoben | ja | 1.2 |
| Verschieben und löschen | eigene Symbole im Gericht-Blatt, „Zurück“ holt Gelöschtes wieder | ja | Rückmeldung |
| Tauschen | belegter Tag tauscht, Gang bleibt | ja | 1.3 |
| Mehrere Gerichte am Tag mit Gängen | Frühstück, Vorspeise, Hauptgericht, Beilage, Nachspeise | ja | 1.2 |
| Ideen je Haushalt | hinzufügen, löschen, einplanen, dazu Vorschläge nach Rezepten und Jahreszeit | ja | 1.2, Rückmeldung |
| Leere Tage füllen | erst Ideen, dann lange nicht Gekochtes, rückgängig | ja | 1.2 |
| Wer kocht, Portionen, Notiz | je Gericht | ja | 1.3 |
| Als gekocht markieren | „zuletzt gekocht“ und Vorräte werden angepasst | ja | 1.3 |
| Gericht nicht einkaufen | seine Zutaten zählen nicht mit | ja | 1.3 |
| Wochenplan aus KI oder langem Text | Namen, Links, Gänge und Rezepte erkannt | ja | 1.9 |
| Woche kopieren und als Text ausgeben | | Export ja | 1.9 |

## Rezepte

| Funktion | Fertig, wenn | Kern | Aufgabe |
|---|---|---|---|
| Rezept nur aus Name oder Link | gleichwertig in der Liste | ja | 1.4 |
| Aus Cookidoo teilen, Link anderer Seiten | Rezept mit Zutaten ist da | ja, vom Mac aus echt bestätigt | 2.8, 3.3 |
| Rezept als Text, mehrere auf einmal, Vorlage | Vorschau, dann speichern | ja | 1.9 |
| Bearbeiten, Schnellrezept, Schlagwörter, Zeit, Schwierigkeit | nur der Titel ist nötig, Zutaten als Text, Ungeändertes behält alle Angaben | ja | 4.1 |
| Duplizieren, Portionen umrechnen | Mengen ändern sich sofort | ja | 1.3 |
| Bewertung, Favorit, Notiz, zuletzt gekocht, Herkunft | für alle im Haushalt gleich | ja | 1.3 |
| Suchen und filtern | Favoriten, Schnell, Saison, dazu Suche in Zutaten und Schlagwörtern | ja | 1.4 |
| Rezeptbild | verkleinert, höchstens 300 KB | ja | 4.1 |
| Ernährung | vegetarisch einmal einstellen, KI-Anweisungen wissen es, unpassende Zutat wird genannt | ja | 1.8, 4.5 |
| Saisonkalender Deutschland | je Monat frisch, aus dem Lager, bald neu. 61 Sorten | ja | 1.4 |

## Einkauf und Bring!

| Funktion | Fertig, wenn | Kern | Aufgabe |
|---|---|---|---|
| Woche oder Zeitraum an Bring! | durchgehen und senden, unter 1 s, mit „Zurück“ | ja | 1.5, 2.6 |
| Addieren, umrechnen, nur Neues, fremder Text bleibt | Regeln in bring-transfer.md | ja | 2.6 |
| Vor dem Senden durchgehen | steht immer davor, eine Liste für die ganze Planung. Abgewähltes kommt für diese Tage nicht wieder | ja | Rückmeldung |
| Gericht hinten im Untertitel | abschaltbar, fällt weg, wenn zu lang | ja | 1.5 |
| Grundzutaten weglassen | einstellbar | ja | 1.8 |
| **Mehrere Listen** | Reiter, Auswahl, Reihenfolge, Hauptliste | ja | 1.5, 1.6 |
| Artikel mit fester Liste | Zahnpasta landet immer in der Drogerie | ja | 1.6 |
| Zwischen Listen verschieben, abhaken, leeren | rückgängig | ja | 2.7 |
| Artikel umbenennen | neuer Name auf der Bring!-Liste, rückgängig | ja | Rückmeldung |
| Markierungen: dringend, Angebot, wenn’s passt | gehen an Bring! mit, fest je Artikel oder für alle auf einmal | ja, am echten Konto bestätigt | Rückmeldung |
| Geschriebene Liste mit der Bring!-Liste zusammenzählen | Tomatenmark 1 und 1 wird 2 | ja | Rückmeldung |
| Einlesen und ausgeben | Text für KI, Abhakliste, CSV, JSON, alles wieder einfügbar | ja | 1.5 |
| Verlauf, gebündelt, nur hier | ein Rutsch, ein Eintrag, dazu Änderungen direkt in Bring! | ja | 1.5, 4.3 |
| Offizieller Import als Ersatz | für Gäste ohne Bring! | ja | 4.4 |

## Einfügen

| Funktion | Fertig, wenn | Kern | Aufgabe |
|---|---|---|---|
| Art von selbst erkannt | Gerichte, Rezept, Woche, Liste, Link. „Rezept: Tomatensuppe“ ist ein Gericht | ja | 1.9 |
| Art mit einem Tipp ändern | Gerichte oder Einkaufsliste | ja | 1.9 |
| Menge vorn oder hinten, Untertitel, Unklares markiert | alle Beispiele in formate.md | ja | 1.9 |
| Anweisung für KI kopieren | Liste, Rezept, Woche nur mit Namen, Woche mit Rezepten, Kochen mit Vorräten | ja | 1.9 |
| Aus jeder App teilen | Android Teilen-Menü, iPhone Kurzbefehl. Ein Link landet am nächsten freien Tag | ja, am echten Handy offen | 3.3 |
| PDF, Foto und Screenshot | Text im Handy gelesen oder an die KI-App geteilt | ja | 3.4 |

## Vorrat

| Funktion | Fertig, wenn | Kern | Aufgabe |
|---|---|---|---|
| Mengen in üblicher Einheit, plus und minus | „Reis“ ohne Angabe zählt als 1 kg | ja | 1.7 |
| Mindestbestand, Fehlendes an Bring! | ein Knopf | ja | 1.7 |
| Haltbarkeit | „noch 3 Tage“ in Worten, Vorlauf einstellbar | ja | 1.7 |
| Immer da | wird nie gekauft, steht in Worten da | ja | 1.7 |
| Vorhandenes abziehen, auch Stück gegen Kilo | nur der Rest wird gekauft | ja | 2.6 |
| Verbrauch durch Kochen, Einkauf übernehmen | „5 gekauft, in den Vorrat?“, einmal beantwortet ist Ruhe, rückgängig | ja | 1.3, 4.2 |

## Haushalt und Einstellungen

| Funktion | Fertig, wenn | Kern | Aufgabe |
|---|---|---|---|
| Einstellungen hinter dem Zahnrad | entstehen aus settings.ts | ja | 1.8 |
| Anmelden mit Bring!, Haushalt von selbst finden | Hauscode oder Einladung genügt | ja | 2.3 |
| Einladung per Link, auch ohne Bring! | 3 Tage gültig, zurückziehbar | ja | 2.3 |
| Sofort auf allen Handys | unter einer halben Sekunde im Mobilfunk | ja | 2.4 |
| Personen am Profilbild | Name beim Antippen | ja, Bild echt bestätigt | 1.8 |
| Besitzer und Mitglied | Entfernte verlieren sofort den Zugriff | ja | 1.8, 2.3 |
| Geräte abmelden, Konto und Haushalt löschen | sofort und vollständig | ja | 1.8, 2.3 |
| Sicherung laden und einspielen | nur der Besitzer spielt ein | ja | 1.8 |
| Offline lesen und ändern | Start im Flugmodus | nein | 3.1 |
| Hell und dunkel | automatisch oder fest | ja | 1.8 |
| Schrift normal, groß, sehr groß | nichts läuft über, alles bleibt bedienbar | ja | Rückmeldung |

## Bewusst nicht dabei

Eingebaute KI, Barcode, Preise, Nährwerte, eigener Einkaufsmodus, Kochmodus. Jedes davon kostet Einfachheit oder Geld. Ideen für später stehen in erweitern.md.
