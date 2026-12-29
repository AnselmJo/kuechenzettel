# Start in Claude Code

## 1. Neue Fassung holen (Mac, Terminal)

Der alte Ordner wird nicht mehr gebraucht. Node 22.18 oder neuer genügt.

```bash
cd ~/Downloads
mv kuechenzettel kuechenzettel-alt
unzip Kuechenzettel.zip
cd kuechenzettel
npm install
npm test
```

## 2. Vorabtest noch einmal

```bash
npm run vorabtest
```

Die Liste **Küchenzettel-Test** muss in Bring! noch da sein. Die Reste vom ersten Lauf räumt der Test selbst weg, andere Listen fasst er nicht an.
E-Mail und Passwort werden nur für diesen Lauf benutzt. Ergebnis: `vorabtest-ergebnis.md`, ohne Zugangsdaten.

Es geht auch mit einem ✗ weiter, Claude Code wertet das Ergebnis zuerst aus.

## 3. Claude Code starten

```bash
git init && git add -A && git commit -m "Ausgangsstand"
claude
```

Diesen Text einfügen:

```text
Lies CLAUDE.md, docs/plan.md, docs/oberflaeche.md und docs/aufgaben.md, danach vorabtest-ergebnis.md.

1. Werte den Vorabtest aus (Aufgabe 0.2). Weicht das echte Bring! von der Attrappe ab, passe zuerst scripts/bring-attrappe.ts an, ergänze einen Test, der den Fehler zeigt, und korrigiere dann den Code.
2. Setze Phase 1 um, Aufgabe für Aufgabe. docs/oberflaeche.md ist die Vorgabe, der jetzige Entwurf in src/web nur das Ausgangsmaterial. Mach nach jeder Aufgabe Bildschirmfotos in 360 px, hell und dunkel, sieh sie dir an und vergleiche sie mit der Vorgabe.
3. Nach jeder Aufgabe: npm run build, npm test, bei Serveränderungen npm run test:server. Dann in docs/aufgaben.md abhaken und committen.
4. Halte nach Phase 1 an und sag mir, wie ich es am Handy im WLAN ansehe.

Halte es einfach. Baue nichts, was nicht in den Vorgaben steht, und frag nach, wenn etwas unklar ist, statt zu raten. Mein Bring!-Passwort und die Geheimnisse für den Server bekommst du nicht. Wenn du sie brauchst, sag mir, welchen Befehl ich selbst starten soll.
```

Danach genügt: `Setze Phase 2 aus docs/aufgaben.md um, gleiche Arbeitsweise.`

## Was du selbst vorbereiten kannst

Erst für Phase 2 nötig:

- kostenloses Cloudflare-Konto, **ohne** Zahlungsdaten, mit Zwei-Faktor-Anmeldung
- GitHub-Konto mit Zwei-Faktor-Anmeldung
- ein Eintrag im Passwortspeicher für `SECRET` und `HAUSCODE`
