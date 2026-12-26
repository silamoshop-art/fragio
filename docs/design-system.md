# Fragio – Designsystem und Website

Stand: 26.12.2026. Gilt für `packages/landing/public`. Werte stehen in `site.css` unter `:root`; dort ändern, nicht in einzelnen Regeln.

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
- Im Produktfenster behält die verdeckte Ansicht ab 600 px ihren Platz (`.views > [hidden]`), damit beim Umschalten nichts springt.
- Unter 900 px stellt `site.css` die Abschnitte ab dem dritten während des Ladens zurück (`content-visibility`), `site.js` gibt sie danach frei. Firefox ist ausgenommen, bis es dort geprüft ist.
- Logo: Geometrie unverändert. `logo-mark-108.png` ist nur eine verkleinerte Kopie für die Kopfzeile (15 KB).

## Dateien

| Datei | Aufgabe |
|---|---|
| `packages/landing/partials/` | Kopf- und Fußzeile. Nach Änderung `node packages/landing/partials/sync.mjs` ausführen |
| `site.css`, `site.js` | Gestaltung; Menü, Adressprüfung, Produktfenster (`EXAMPLES`), Einsatzbereiche |
| `demo.js` | alle Zustände der Demo |
| `i18n.js` | Englisch. Geänderter deutscher Text → Schlüssel mitziehen |
| `preise.config.js` | Preise, derzeit `veroeffentlicht: false` |

## Tastatur und Chatfenster

- Das geöffnete Handymenü setzt den Fokus auf den ersten Punkt. Tab über das Ende hinaus schließt es, Escape führt zurück zum Knopf.
- Das Chatfenster (`packages/widget/public/widget.js`) füllt bis 480 px Breite den Bildschirm und hält dort den Fokus. Escape schließt es überall und bringt den Fokus zum Startknopf zurück.
- Logo und Vorschläge des Chats laden erst beim Öffnen. Die gewählte Bot-Farbe wird für Text so weit abgedunkelt, dass er lesbar bleibt.
- Vor der ersten Frage steht der Hinweis zur Verarbeitung. Gespeichert wird nur nach Zustimmung; „Speicherung ändern“ öffnet die Auswahl erneut.

## Weg zur Anfrage

Ziel sind qualifizierte Tests und Anfragen. Keine künstliche Verknappung, keine erfundenen Zahlen oder Referenzen.

1. **Einstieg.** Der erste Satz sagt, was Fragio ist. Das Adressfeld steht auf der Startseite oben und unten sowie am Ende von Funktionen, Über Fragio und Ehrlichkeitstest.
2. **Nutzen.** Der Aufwandsrechner arbeitet mit den Zahlen des Besuchers (Fragen × Minuten × 52 ÷ 60). Er nennt den Aufwand und verspricht keine Ersparnis. Es wird nichts übertragen.
3. **Wartezeit.** Die erste Frage lässt sich schon während des Lesens stellen. Sind alle Plätze belegt (`code: "busy"`), wartet die Demo und startet selbst, höchstens 12 Versuche.
4. **Erste Frage.** Die Vorschläge richten sich nach den gelesenen Seiten (`SUGGEST` in `demo.js`).
5. **Nächster Schritt.** Nach der ersten beantworteten Frage erscheint „Einsatz anfragen“ mit vorbereiteter Nachricht. Scheitert der Test zweimal, gibt es den Weg zum Kontakt.
6. **Versand.** `Fragio.contactForm` in `site.js` gilt für Kontaktseite und Demo. Es sendet frühestens nach 3,2 Sekunden, weil der Server schnellere Eingaben still verwirft.

**Fragen im Chat.** Preis, Kauf und Einbau von Fragio klärt Peter Obermüller persönlich. Der Bot nennt dazu keinen Preis und verweist auf Kontaktseite oder E-Mail (feste Regel in `rag/prompt.ts`). Preise einer getesteten Website nennt er.

**Quellen.** Als „Quelle“ steht unter einer Antwort nur, was sie selbst verlinkt. Ein Verweis auf die Kontaktseite zählt nur, wenn die Frage dorthin gehört. Sonst heißen die Einträge „Durchsuchte Seiten“ (`demo.js`, `widget.js`).

Aussagen über das Verhalten des Sprachmodells immer als Absicht formulieren („ist darauf ausgelegt“), nicht als Garantie.

Website und Wartungsplan im Produktfenster bleiben auch auf Englisch deutsch. Die Dokumente unter „Einsatzbereiche“ sind übersetzt.

Backend: Die Demo liest drei Seiten gleichzeitig, ohne Bilder und Schriften, und beginnt nach 75 Sekunden keine neuen Seiten mehr. Nach 105 Sekunden bereitet sie keine weiteren Seiten mehr auf, damit der Test höchstens rund zwei Minuten dauert. Die fertige Liste zeigt nur Seiten, die der Bot wirklich kennt. Alle Sperren und Mengengrenzen gelten unverändert. Schließt der Besucher die Seite, bricht das Lesen ab. Backups enthalten keine Demo-Daten. Kontakt-E-Mails lassen sich direkt beantworten (Reply-To); ohne eingerichteten Versand meldet das Formular einen Fehler.

Frühere Ergänzungen: `routes/demo.ts` meldet die Phase „aufbereiten“ und gibt keine internen Fehlertexte mehr aus; `routes/chat.ts` meldet `noAnswer`; `server.ts` leitet `/preise.html` auf `/#preise` und setzt Cache-Zeiten (Schriften ein Jahr, CSS/JS/Bilder zehn Minuten, HTML immer geprüft). SSRF-Schutz, Limits und Zugriffsregeln sind unverändert. Keine neuen npm-Abhängigkeiten.

**Nach einem Update** können Besucher bis zu zehn Minuten altes CSS/JS sehen.

## Geprüft am 26.12.2026 (lokal, Chromium 151 und Edge 159)

- **Darstellung:** 10 Seiten sowie 404 und 410, 23 Breiten von 320 bis 2560 px, Deutsch und Englisch. Kein waagrechtes Scrollen, kein abgeschnittener Text, Textkontrast nach AA (gerechnet bei 320, 768 und 1440 px), keine Konsolenfehler. Größere Textabstände (WCAG 1.4.12) bei 390 px geprüft.
- **Tastatur:** jede Seite bei 1440 und 390 px durchgetabbt, Fokus immer sichtbar und im Bild. Menü bis 320 × 256 px, das entspricht 400 % Zoom. Chatfenster bei fünf Breiten.
- **SEO:** je eine H1, eigener Titel und Beschreibung, Canonical, Vorschaubild, Überschriftenfolge, FAQ-Daten gleich dem sichtbaren Text, Sitemap. 27 interne Links erreichbar.
- **Demo und Anfrage mit nachgebildeten Antworten:** 32 und 39 Prüfungen, dazu acht Fälle der Quellenanzeige in Demo und Chatfenster.
- **Echte KI (Claude Haiku 4.5):** Demo mit fragio.at und 8 Fragen, Chatfenster der gebauten Fassung mit 6 Fragen. Preis- und Kauffragen auf Deutsch, Englisch und Französisch sowie an einer erfundenen Fahrschule mit Preisliste.
- **E-Mail:** eine echte Testnachricht über das Kontaktformular, vom Mailserver angenommen. Gilt für den Zugang in der lokalen `.env`; am Server nach der Veröffentlichung wiederholen.
- **Für Screenreader:** Zugänglichkeitsbaum aller Seiten, der Demo und des Chatfensters aus Chromium. Alle Bedienelemente und Bilder haben Namen oder sind als Schmuck gekennzeichnet. Ersetzt keinen Test mit einem echten Screenreader.
- **Reaktion auf Eingaben** am simulierten Handy mit 4× langsamerem Prozessor: höchstens 152 ms (Ziel INP unter 200 ms).
- **Gesamtdurchlauf** gegen die gebaute Fassung im Produktionsmodus mit Wegwerf-Datenbank, Ersatz-KI und ohne E-Mail-Versand: 31 Prüfungen (Zustimmung, Speicherung, Widerruf, Quellen, Überlast, Verbindungsabbruch, ungültige Adressen, Mengengrenzen, Formular ohne JavaScript).
- **Layoutsprünge** mit 1,5 s verspäteter Schrift: höchstens 0,047 (KI & Daten bei 1440 px), sonst unter 0,02.
- **Laden der Startseite** am simulierten Handy (1,6 Mbit/s, 150 ms, 4× langsamerer Prozessor), zwei Reihen mit je 12 abwechselnden Läufen gegen den vorherigen Commit: LCP im Median 1,50 s statt 1,62 s und 1,52 s statt 1,64 s. Gemessen am 25.12., Laborwerte, kein Lighthouse.
- **Erreichbarkeit beim Einlesen:** Während zwei Websites mit je 50 Seiten gleichzeitig eingelesen wurden, lud die Startseite im Median in 0,17 s (in Ruhe 0,08 s), höchstens in 0,43 s. 233 Aufrufe ohne Fehler, gemessen lokal ohne Netzverzögerung.
- **Große Website in der Demo:** Von 50 Seiten wurden lokal 41 aufbereitet, bei zwei Tests gleichzeitig je 20. Am Server nicht gemessen.
- **Demo verlassen:** 86 nachgestellte Besucher gingen zu verschiedenen Zeitpunkten, jeder Platz war nach höchstens 0,2 s wieder frei. Endet der Browser mitten im Lesen, sieht der Besucher eine Fehlermeldung, und vorhandenes Wissen bleibt erhalten.
- **Backend:** Build, `test:quota`, `test:recrawl`, `test:limits` und `test:trial` (mit Ersatz-KI) bestanden. `test:trial` endet unter Windows danach manchmal mit einer Node-Meldung (`UV_HANDLE_CLOSING`), auch mit dem vorherigen Commit.
- Rechtsseiten: Text unverändert gegenüber dem vorherigen Commit.

`test:billing` nicht am Arbeitsrechner mit echten Rechnungen starten: Der Test schreibt PDF-Dateien nach `data/invoices`, auch mit eigener Test-Datenbank.

Nicht geprüft: Safari, Firefox, echte Geräte, echte Screenreader, E-Mail-Versand am Server, Betrieb mit Docker. Es wird keine vollständige WCAG-Konformität behauptet.

## Offene Entscheidungen

1. **Farbe des Chatfensters.** Der Bot auf fragio.at ist rot (`#ff2600`) eingestellt. Passend wäre `#1250DC`, Abstand 20/20 px. Das steht in der Produktionsdatenbank und lässt sich im Admin ändern.
2. **Anfragen-Grenze.** 120 Anfragen pro Minute und IP-Adresse zählen auch CSS, Skripte und Bilder. Ein erster Besuch braucht 10 davon, ein Demo-Durchlauf von fragio.at 53. Ab etwa 13 neuen Besuchern pro Minute hinter einem gemeinsamen Anschluss fehlen Dateien. Empfehlung: statische Dateien ausnehmen, die Grenze für die API behalten.
3. **Preise.** Erst nach Bestätigung in `preise.config.js` eintragen und freischalten.
4. **Einsatz auf fremden Websites.** Technisch gesperrt: `widget.js` und Server lassen nur fragio.at und localhost zu.
5. **Logo-Fassungen.** `favicon.svg` und `logo.svg` sind etwas anders gezeichnet als `logo-mark.png`.
6. **Messung.** Nicht eingebaut. Sinnvoll wären später reine Tageszähler ohne IP und Cookies (Demo gestartet, erste Antwort, Kontakt gesendet).
7. **„Fragio wird von Peter Obermüller entwickelt“.** Steht unter „Häufige Fragen“ und „Über Fragio“. Bitte bestätigen, dass es so stimmt.

## Lokal starten und veröffentlichen

```bash
PORT=8080 HOST=127.0.0.1 LIVE_DEMO_ENABLED=true npx tsx packages/backend/src/server.ts
```

Veröffentlichung siehe [DEPLOYMENT.md](../DEPLOYMENT.md). Screenshots: [docs/screenshots](screenshots).
