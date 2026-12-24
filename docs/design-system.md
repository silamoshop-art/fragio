# Fragio – Designsystem und Website

Stand: 24.12.2026. Gilt für `packages/landing/public`. Werte stehen in `site.css` unter `:root`; dort ändern, nicht in einzelnen Regeln.

## Gestaltungsrichtung

Die Leitidee heißt **„Die Stelle“**: Man sieht, wo im Dokument die Antwort steht. Drei Rollen sind überall gleich gestaltet:

| Rolle | Form | Klasse |
|---|---|---|
| Frage | blaue Sprechblase, Spitze unten links wie im Logo | `.q` |
| Antwort | normaler Text ohne Blase | `.a` |
| Fundstelle | hellblaue Markierung im Dokument, in der Seitenliste und an der Quelle | `.is-source`, `.hit`, `mark`, `.src-item` |

Beispiel-Dokumente (`.paper`) haben bewusst eigene Farben und Systemschriften. So bleibt klar, was dem Kunden gehört und was Fragio ist. Alle Beispiele sind erfunden und so gekennzeichnet.

Weißer Grund, eine blaue Fläche hinter dem Produktfenster, eine am Schluss, dazwischen ein nachtblauer Abschnitt. Diese Flächen nicht direkt aneinandersetzen. Linien nur, wo sie trennen müssen (Tabellen, FAQ, Kopfzeile).

Texte: ganze, normale Sätze. Keine Gegensatz-Slogans („X statt Y“), keine Gedankenstriche. Aufgezeichnete Bot-Antworten bleiben wörtlich.

Im Browser angesehen: linear.app, stripe.com/de, ableton.com/de, pentagram.com. Vitra und Intercom waren nicht abrufbar (403). Nicht übernommen: Layouts, Texte, Grafiken.

Vermeiden: Verläufe, Leuchteffekte, Funkelsymbole, Pillen, Hinweiszeilen über Überschriften, drei gleiche Kacheln, Einblendungen beim Scrollen, erfundene Zahlen.

## Farben

| Token | Hex | Zweck |
|---|---|---|
| `--bg` / `--surface` / `--subtle` | #FFFFFF / #FFFFFF / #F0F3F9 | Seite / Fenster und Felder / ruhige Flächen |
| `--dark` | #0A1430 | nachtblauer Abschnitt |
| `--ink` / `--muted` | #0E1730 / #536079 | Text / Nebentext |
| `--line` / `--line-strong` | #DBE0EA / #7D89A2 | Trenner / Feldrahmen |
| `--accent` / `--accent-hover` | #1250DC / #0D3EB0 | Fragen, Buttons, Links, zwei Flächen |
| `--mark` / `--mark-strong` | #CFDEFF / #B4CBFF | Fundstelle / Hover |
| `--danger` / `--ok` | #A32A1E / #1D6A44 | Fehler / erledigt |

Alle Töne sind aus dem Logo abgeleitet: das leicht abgedunkelte mittlere Blau und das Nachtblau des Gesichts. Die im Briefing empfohlenen warmen Startwerte (#FAFAF8, #212422, #202522) wurden ersetzt, weil sie neben dem Logo grünlich-grau wirkten.

## Schrift

**Schibsted Grotesk** (variabel, SIL OFL 1.1, Lizenz in `fonts/`), selbst gehostet: 47 KB, dazu 21 KB erweiterte Zeichen nur bei Bedarf. Mit Logo, Überschrift und Fließtext verglichen mit Public Sans, Instrument Sans, IBM Plex Sans und Hanken Grotesk. Gewählt wegen der eigenständigen Formen (I mit Serifen, breites g) bei guter Lesbarkeit im Kleinen. Public Sans war zu austauschbar.

Startseitentitel 38–64 px, H1 34–52, H2 29–42, H3 20–23, Fließtext 16–20, Hinweise 14. Die zwei großen Sätze im blauen und nachtblauen Abschnitt 32–54 (`--t-display`). Überschriften Gewicht 540.

## Raster, Bausteine, Bewegung

- Inhalt maximal 1240 px, 12 Spalten, Abschnittsabstand 72–120 px, Umbruch vor allem bei 900 und 600 px.
- Buttons und Felder 50 px (kompakt 46), Radius 8 px; Fenster 12 px; Papier ohne Radius.
- Symbole: ein Sprite, `icons.svg` (Lucide, ISC).
- Übergänge 180 ms, nur CSS; `prefers-reduced-motion` wird beachtet.
- Logo: Geometrie unverändert. `logo-mark-108.png` ist nur eine verkleinerte Kopie für die Kopfzeile (15 KB).

## Dateien

| Datei | Aufgabe |
|---|---|
| `packages/landing/partials/` | Kopf- und Fußzeile. Nach Änderung `node packages/landing/partials/sync.mjs` ausführen |
| `site.css`, `site.js` | Gestaltung; Menü, Adressprüfung, Produktfenster (`EXAMPLES`), Einsatzbereiche |
| `demo.js` | alle Zustände der Demo |
| `i18n.js` | Englisch. Geänderter deutscher Text → Schlüssel mitziehen |
| `preise.config.js` | Preise, derzeit `veroeffentlicht: false` |

Website und Wartungsplan im Produktfenster bleiben auch auf Englisch deutsch. Die Dokumente unter „Einsatzbereiche“ sind übersetzt.

Backend, nur Ergänzungen: `routes/demo.ts` meldet die Phase „aufbereiten“ und gibt keine internen Fehlertexte mehr aus; `routes/chat.ts` meldet `noAnswer`; `server.ts` leitet `/preise.html` auf `/#preise` und setzt Cache-Zeiten (Schriften ein Jahr, CSS/JS/Bilder zehn Minuten, HTML immer geprüft). SSRF-Schutz, Limits und Zugriffsregeln sind unverändert. Keine neuen npm-Abhängigkeiten.

**Nach einem Update** können Besucher bis zu zehn Minuten altes CSS/JS sehen.

## Geprüft am 24.12.2026 (lokal, Chromium)

- Breiten von 320 bis 1920 px (12 Stufen) auf der Startseite: kein waagrechtes Scrollen.
- 10 Seiten: eine H1, eigener Titel, eigene Beschreibung, Canonical, Feldbeschriftungen, Überschriftenfolge, Textkontrast nach AA (automatisch gerechnet, bei 1440 px auf Deutsch; Startseite samt allen Beispielzuständen auch bei 390 px), keine Konsolenfehler, keine Anfragen an fremde Server. 25 interne Links erreichbar.
- Demo: 31 Prüfungen mit nachgebildeten Antworten (ungültige Adressen, Lesen, Antwort mit und ohne Quelle, Limits, Abbruch, Zeitüberschreitung, eingeschleustes HTML). Zusätzlich echte Durchläufe mit fragio.at und insgesamt 6 Fragen.
- Menü, FAQ, Sprachumschaltung, Tastaturfokus, Weiterleitung, 404 und 410. Kontaktformular nur abgefangen, keine echte E-Mail.
- Laden mobil, gedrosselt (1,6 Mbit/s, 150 ms, 4× CPU): Startseite LCP 1,8–2,1 s (zwei Läufe), CLS 0, 169 KB; Demo LCP 1,4–1,5 s, CLS 0, 166 KB. Laborwerte vom lokalen Server, kein Lighthouse. INP nicht gemessen.
- Impressum, Datenschutz und KI & Daten: deutscher Text zeichengleich mit dem vorherigen Stand.

Nicht geprüft: Safari, Firefox, echte Geräte, Screenreader. Es wird keine vollständige WCAG-Konformität behauptet.

## Offene Entscheidungen

1. **Rechtstexte und Angebot.** Das Impressum beschreibt die Website als privat und ohne angebotene Leistungen. Die Startseite spricht jetzt von Preisen und dauerhaftem Einsatz. Vor der Veröffentlichung klären; die Rechtstexte wurden nicht verändert.
2. **Preise.** Erst nach Bestätigung in `preise.config.js` eintragen und freischalten.
3. **Einsatz auf fremden Websites.** Technisch gesperrt: `widget.js` und Server lassen nur fragio.at und localhost zu.
4. **Logo-Fassungen.** `favicon.svg` und `logo.svg` sind etwas anders gezeichnet als `logo-mark.png`.
5. **Messung.** Nicht eingebaut. Sinnvoll wären später reine Tageszähler ohne IP und Cookies (Demo gestartet, erste Antwort, Kontakt gesendet), nach Anpassung der Datenschutzerklärung.
6. **Tonfall der Antworten.** Der Bot duzt teilweise und schreibt „Der Kontext“. Das liegt am System-Prompt.

## Lokal starten und veröffentlichen

```bash
PORT=8080 HOST=127.0.0.1 LIVE_DEMO_ENABLED=true npx tsx packages/backend/src/server.ts
```

Veröffentlichung siehe [DEPLOYMENT.md](../DEPLOYMENT.md). Screenshots: [docs/screenshots](screenshots).
