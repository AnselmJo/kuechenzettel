# Sicherheit und Datenschutz

Absolut dicht ist nichts. Hier steht, wovor die App schützt, wie, und was bleibt.

## Was geschützt wird

1. Bring!-Passwort und Bring!-Zugang
2. Daten des Haushalts
3. Der Server selbst, damit ihn Fremde nicht benutzen

## Wie

| Gefahr | Schutz | Geprüft |
|---|---|---|
| Fremde probieren über den Server Bring!-Passwörter durch | Tür: ohne Hauscode, Einladung oder bestehende Anmeldung wird Bring! nicht gefragt und nichts von euren Daten gelesen. Eine alte Anmeldung zählt nur, solange man noch zu einem Haushalt gehört. Dahinter Bremse je Anschluss und insgesamt, die sich Versuche dauerhaft merkt und Abgelehntes nicht mitzählt, damit niemand andere aussperrt | server-test, angriff.test |
| Fremde raten den Hauscode | mindestens 12 Zeichen, nach der README 24 zufällige. Nach zehn falschen Versuchen je Anschluss zehn Minuten Pause, auch für den richtigen | https.test |
| Jemand liest im selben Netz mit | nur https: Die Seite leitet um, alle Wege dahinter lehnen ab, bevor etwas gelesen wird. Danach merkt sich der Browser https für ein Jahr | https.test |
| Passwort gelangt in falsche Hände | wird einmal an Bring! weitergereicht, nie gespeichert, nie geloggt | Code, Sicherung im server-test |
| Datenbank wird ausgelesen | Bring!-Zugang liegt verschlüsselt (AES-GCM), gebunden an die Person. Sitzungen und Einladungen nur als Fingerabdruck | sicherheit.test |
| Sitzung wird gestohlen | Cookie nur über HTTPS, für Skripte unsichtbar, nur für diese Adresse, nie von fremden Seiten aus. Läuft nach 180 Tagen ohne Nutzung ab, höchstens 20 Geräte | server-test |
| Fremde Webseite löst etwas aus | jede Änderung und die Live-Verbindung verlangen die eigene Herkunft | server-test |
| Link im Netz setzt etwas in die Woche (`/teilen`) | gleich eingeplant wird nur ein Rezept von Cookidoo aus Teilen-Menü oder Kurzbefehl, und nie ein mitgeschickter Name. Alles andere und alles, was im Browser von fremden Seiten kommt, zeigt erst das Einfügen-Blatt. In der abgelegten App sehen Teilen und ein angetippter fremder Link gleich aus: Dort könnte so ein Link höchstens ein echtes Cookidoo-Rezept einplanen, sichtbar und mit „Zurück“ | server-test, app-test, angriff.test, teilen.test |
| Eingeschleuste Skripte | strenge Inhaltsregel (`public/_headers`), Links nur http und https, Bilder am Inhalt erkannt. PDFs liest das Handy, nicht der Server, Skripte darin laufen nicht | server-test, gerichte.test |
| Handy verloren | „überall abmelden“ trennt alle Geräte sofort, auch eins, das sich gerade dauernd neu verbindet | server-test |
| Entferntes Mitglied kommt zurück | Entfernen macht alle Einladungen ungültig und sperrt den Weg über die Bring!-Liste für alle Neuen, auch für ein zweites Konto. Dann geht es nur mit Einladung | server-test |
| Einladung landet bei Fremden | gilt 3 Tage und für 5 Beitritte, lässt sich zurückziehen | server-test |
| Unsinnige oder riesige Daten | alles wird gegen `model.ts` geprüft, unbekannte Felder abgelehnt, Größen begrenzt | gerichte.test, server-test |
| Ein Mitglied füllt den Speicher oder belegt alle Verbindungen | je Person ein Tagesmaß, das im Alltag niemand erreicht, je Haushalt 9 Mio. Zeichen, Verlauf nach Größe gekürzt, höchstens 8 Verbindungen je Person | angriff.test, server-test |
| Präparierte Webseite hinter einem Rezept-Link | jede Stelle der Seite wird nur einmal gelesen | angriff.test |
| Handy ändert fremde Listen | jeder Aufruf an Bring! läuft mit dem Zugang der Person, nur Listen, auf denen sie selbst Mitglied ist, und nur Artikel, die gerade noch dastehen | server-test |
| Server ruft interne Adressen ab | Rezept-Links nur zu öffentlichen Seiten, jede Weiterleitung einzeln geprüft, Größe begrenzt | sicherheit.test |
| Fremde Bausteine mit Schadcode | wenige Pakete, feste Fassungen, Installationsskripte aus (`.npmrc`), Prüfung bei jedem Hochladen, GitHub-Bausteine auf genaue Fassung festgelegt | pruefen.yml |
| Alte Fassungen bleiben erreichbar | Vorschau-Adressen bei Cloudflare aus, keine Protokolle | wrangler.jsonc |

## Rechte

- **Besitzer:** alles, dazu Mitglieder entfernen, Einladungen zurückziehen, Sicherung einspielen, Haushalt löschen
- **Mitglied und Gast:** alles im Haushalt lesen und ändern, einladen, selbst austreten
- Jeder nutzt nur den eigenen Bring!-Zugang. Andere im Haushalt sehen ihn nie

## Was du tun musst

- Zwei-Faktor-Anmeldung bei **Cloudflare und GitHub** einschalten. Wer dein Cloudflare-Konto hat, hat alles
- `SECRET` und `HAUSCODE` zufällig erzeugen (README) und nur im Passwortspeicher aufheben. Nie ins Projekt, nie in einen Chat
- Bei GitHub „Secret scanning“ und „Push protection“ einschalten
- Verdacht auf Missbrauch: Bring!-Passwort ändern, `SECRET` neu setzen. Das meldet alle ab und macht gespeicherte Zugänge unlesbar

## Durchsicht vom 30.12.2026

Der ganze Server und die App, einmal beim Schreiben und einmal unabhängig gelesen. Gefunden und geschlossen:

1. Die App ließ sich auch ohne https öffnen und nahm dort Anmeldungen an
2. Falsche Hauscodes wurden nicht gezählt. Der erste Versuch, das zu beheben, zählte je Server-Instanz und griff live nicht, jetzt zählt eine Stelle für alle
3. Eine Übergabe konnte sich mit einer Kennung, die nur der Server vergibt, aus dem Verlauf heraushalten
4. Wurde Bring! getrennt, während gerade ein neuer Schlüssel kam, wurde der noch gespeichert
5. Nach „Konto löschen“ scheiterte die nächste Anmeldung
6. Ein entferntes Mitglied kam mit einem zweiten Bring!-Konto auf derselben Liste wieder herein
7. Wer sich beim Entfernen oder Abmelden dauernd neu verband, konnte weiter mitlesen. Eine zweite offene Verbindung überlebte das Abmelden
8. Die Bremse vergaß nach Sekunden Ruhe alle Versuche, und einer konnte sie für alle zuziehen
9. Ein einzelnes Mitglied konnte Speicher und Verbindungen füllen
10. Löschte die letzte Person ihr Konto, blieben die Daten des Haushalts liegen
11. Ein ungültiger geteilter Link machte die App leer, eine präparierte Rezeptseite kostete viel Rechenzeit
12. Ein fremder Link konnte sich über eine Umleitung selbst in die Woche setzen

## Was bleibt

- Cloudflare betreibt den Server und könnte technisch zugreifen
- Wer ein entsperrtes Handy in der Hand hat, sieht den Haushalt
- Mitglieder vertrauen einander: Jedes darf alles ändern. Dafür gibt es Verlauf, Rückgängig und Sicherung
- Fremde Rezeptbilder werden von ihrer Seite geladen, die dabei die Internetadresse sieht
- Neue auf der gemeinsamen Bring!-Liste finden den Haushalt von selbst, brauchen zur Anmeldung aber den Hauscode oder eine Einladung
- Viele sinnlose Anfragen könnten das Gratis-Kontingent eines Tages aufbrauchen. Dann geht die App bis zum nächsten Tag nicht, Kosten entstehen keine

## Vor jeder Veröffentlichung

`npm run build && npm test && npm run test:server && npm run test:app && npm audit`, dazu in Claude Code `/security-review` auf die Änderungen.

## Schnittstelle von Bring!

Der direkte Weg ist nicht offiziell zugesagt. Er kann sich ohne Ankündigung ändern und ist womöglich nach den Nutzungsbedingungen nicht erlaubt. Das entscheidet jeder Betreiber für sich. Der offizielle Import ist dokumentiert, braucht aber eine Bestätigung in Bring! und eine öffentlich lesbare Seite. Sie enthält nur Artikel, hat eine unratbare Adresse und läuft nach einer Stunde ab.

## Datenschutz

Für den eigenen Haushalt gedacht. Ein öffentlicher Dienst nähme fremde Passwörter entgegen und fiele unter die DSGVO mit allen Pflichten. Davon rate ich ab.
Konto und Haushalt lassen sich vollständig löschen. Die Bremse merkt sich je Anmeldeversuch höchstens einen Tag lang einen Fingerabdruck der Internetadresse, nie die Adresse selbst. Von Cookidoo werden nur Titel, Link, Portionen, Zeit und Zutaten gespeichert, gekocht wird in Cookidoo. Von anderen Seiten zusätzlich die Zubereitung, nur für den eigenen Haushalt. Bilder werden verlinkt, nicht kopiert.

## Zweite Durchsicht vom 30.12.2026

Alles, was seit der ersten dazukam, noch einmal unabhängig gelesen. Kein Weg für Fremde hinein, aber Fehler, die Daten verfälscht oder die App gestört hätten. Jeder hat jetzt einen Test, der vorher fehlschlug:

1. Ging nur eine von zwei Listen durch oder die Antwort verloren, schickte der zweite Versuch alles doppelt. Ebenso, wenn zwei Handys zugleich dieselbe Grundzutat anhakten
2. Räumten zwei Handys denselben Einkauf ein, stand er doppelt im Vorrat
3. Wählten zwei beim Durchgehen zugleich etwas ab, blieb nur eins davon. Beides steht jetzt je Artikel in einem eigenen Feld
4. Ein präparierter geteilter Text konnte die App über Sekunden anhalten oder leer machen. Text wird jetzt gekürzt, bevor er gelesen wird
5. Beim Bearbeiten verloren Schritte wie „1.5 kg Kartoffeln“ ihre erste Zahl, und eine überlange Zutat verwarf alle Änderungen
6. Ließ sich ein Teil der App nicht laden, blieb die Seite leer. Jetzt steht dort, was hilft
7. Plan B: Cloudflares Werkzeug bringt ein Fenster in die Datenbank mit. Von außen war es zu, jetzt ist es ganz aus. Die Anleitung verwies außerdem auf Befehle, die die Geheimnisse bei Cloudflare ersetzt hätten
