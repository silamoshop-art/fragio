/* Fragio – Sprachumschaltung Deutsch/Englisch.
 * Deutsch ist die Ausgangssprache im HTML. Für Englisch gibt es zwei Wege:
 *   1. Elemente mit reinem Text: Nachschlag des deutschen Textes im Wörterbuch EN.
 *   2. Elemente mit Links oder Umbrüchen: englisches HTML im Attribut data-i18n-en.
 * Fehlt ein Eintrag, bleibt der deutsche Text stehen. Ändert sich ein deutscher Text,
 * muss der Schlüssel hier mitgeändert werden. Bereiche mit data-no-i18n (Demo,
 * Beispielfenster) übersetzen sich selbst und hören auf das Ereignis „fragio:lang“. */
(function () {
  "use strict";
  var KEY = "fragio_lang";

  var EN = {
    // Kopf- und Fußzeile
    "Zum Inhalt springen": "Skip to content",
    "Funktionen": "Features",
    "So funktioniert es": "How it works",
    "Einsatzbereiche": "Use cases",
    "Preise": "Pricing",
    "Kontakt": "Contact",
    "Kostenlos testen": "Try for free",
    "Menü": "Menu",
    "Schließen": "Close",
    "Demo": "Demo",
    "Häufige Fragen": "Frequently asked questions",
    "Ehrlichkeitstest": "Honesty test",
    "KI & Daten": "AI & data",
    "Über Fragio": "About Fragio",
    "Impressum": "Imprint",
    "Datenschutz": "Privacy",
    "Der KI-Auskunftsassistent für Websites und PDF-Dokumente. Mit Quellenangabe, entwickelt in Österreich.": "The AI information assistant for websites and PDF documents. With sources, developed in Austria.",

    // Startseite: Einstieg und Beispiel
    "Adresse Ihrer Website": "Address of your website",
    "Website kostenlos testen": "Test website for free",
    "Beispiel: Fragio auf der Website eines Herstellers": "Example: Fragio on a manufacturer’s website",
    "Beispiel": "Example",
    "KI-Assistent": "AI assistant",
    "Gibt es das Gerät auch in Schwarz?": "Is the unit also available in black?",

    // Vergleich
    "Website öffnen": "Open the website",
    "PDF herunterladen": "Download a PDF",
    "Frage stellen": "Ask a question",
    "Quelle öffnen": "Open the source",

    // Grundlage
    "So prüfen Sie Fragio selbst": "How to check Fragio yourself",
    "Liest Fragio auch PDF-Dokumente?": "Does Fragio also read PDF documents?",
    "Ja, Fragio liest auch verlinkte PDF-Dokumente ein und nutzt sie als Grundlage für Antworten — allerdings nur PDFs, die von der Website aus verlinkt sind.": "Yes, Fragio also reads linked PDF documents and uses them as a basis for answers — but only PDFs that are linked from the website.",
    "Quelle": "Source",
    "Unterstützt Fragio auch Telefonanrufe?": "Does Fragio also support phone calls?",
    "Das kann ich anhand der Website nicht beantworten. […]": "I cannot answer that from the website. […]",
    "Keine passende Stelle auf der Website": "No matching passage on the website",

    // Funktionen (Startseite)
    "Gelesene Inhalte": "Content read",
    "Seite": "Page",
    "Dokument": "Document",
    "Wartungsplan L 200": "Maintenance schedule L 200",
    "Gerät": "Unit",
    "Filter": "Filters",
    "Kondensatablauf": "Condensate drain",
    "12 Monate": "12 months",
    "6 Monate": "6 months",
    "Liefern Sie auch in die Schweiz?": "Do you also deliver to Switzerland?",
    "Aktualisierung": "Update",
    "Einmal pro Woche": "Once a week",

    // Ablauf
    "Website eingeben": "Enter your website",

    // Einsatzbereiche
    "Einsatzbereich": "Use case",
    "Unternehmen und Hersteller": "Companies and manufacturers",
    "Bildungseinrichtungen": "Educational institutions",
    "Gemeinden": "Municipalities",
    "Hotels und Tourismus": "Hotels and tourism",
    "Verbände und Vereine": "Associations and clubs",

    // Preise
    "Website testen": "Test website",

    // Fragen
    "Alle Fragen ansehen": "See all questions",
    "Fragio und die Antworten": "Fragio and its answers",
    "Einsatz auf der eigenen Website": "Use on your own website",
    "Daten und Hintergrund": "Data and background",
    "Was ist Fragio?": "What is Fragio?",
    "Ein KI-Chatbot für Websites, der darauf ausgelegt ist, Fragen nur aus den Inhalten einer Website zu beantworten, mit Quellenangabe.": "An AI chatbot for websites designed to answer questions only from the content of a website, with a source.",
    "Wie funktioniert Fragio?": "How does Fragio work?",
    "Fragio liest die öffentlichen Seiten einer Website und zerlegt den Text in Abschnitte. Zu einer Frage werden die passenden Abschnitte gesucht. Ein Sprachmodell formuliert daraus die Antwort und nennt die Quelle.": "Fragio reads the public pages of a website and splits the text into passages. For each question it looks up the matching passages. A language model formulates the answer from them and names the source.",
    "Woher kommen die Antworten?": "Where do the answers come from?",
    "Was passiert, wenn Fragio keine Antwort kennt?": "What happens if Fragio does not know the answer?",
    "Fragio ist darauf ausgelegt, das offen zu sagen, statt eine Antwort zu erfinden. Ganz ausschließen lassen sich Fehler bei keinem KI-System.": "Fragio is designed to say so openly instead of inventing an answer. Errors cannot be ruled out entirely with any AI system.",
    "Kann Fragio sich irren?": "Can Fragio be wrong?",
    "Ja. Kein KI-System ist fehlerfrei. Deshalb gehört die Quelle zur Antwort, damit Sie nachlesen können.": "Yes. No AI system is free of errors. That is why the source belongs to the answer, so you can look it up.",
    "Welche Websites kann ich testen?": "Which websites can I test?",
    "Öffentlich erreichbare Websites, die Ihre eigenen sind oder die Sie dafür verwenden dürfen. Inhalte hinter einem Login liest Fragio nicht. Sperrt eine Website automatische Zugriffe, ist kein Test möglich.": "Publicly accessible websites that are your own or that you are allowed to use. Fragio does not read content behind a login. If a website blocks automated access, a test is not possible.",
    "Kann Fragio PDF-Dokumente lesen?": "Can Fragio read PDF documents?",
    "Ja, wenn sie auf der Website verlinkt sind und auslesbaren Text enthalten. Eingescannte Seiten ohne Text kann Fragio nicht lesen. In der Demo sind es bis zu 3 Dokumente.": "Yes, if they are linked on the website and contain readable text. Fragio cannot read scanned pages without text. The demo covers up to 3 documents.",
    "Wie werden Inhalte aktualisiert?": "How is content updated?",
    "Im laufenden Einsatz wird die Website einmal pro Woche neu eingelesen. Schlägt ein Durchlauf fehl, bleibt der bisherige Stand erhalten.": "In regular use, the website is re-read once a week. If a run fails, the previous version is kept.",
    "Kann Fragio in bestehende Websites integriert werden?": "Can Fragio be integrated into existing websites?",
    "Fragio ist als Chatfenster gebaut, das über ein kurzes Skript in eine bestehende Seite eingefügt wird. Ob das zu Ihrer Website passt, klären wir gemeinsam vor einem Einsatz.": "Fragio is built as a chat window that is added to an existing page with a short script. We will find out together whether that suits your website before it is used.",
    "Wo werden Daten verarbeitet?": "Where is data processed?",
    "Benötige ich für die Demo ein Benutzerkonto?": "Do I need an account for the demo?",
    "Nein. Sie geben nur die Adresse der Website ein.": "No. You only enter the address of the website.",
    "Was kostet der dauerhafte Einsatz?": "What does permanent use cost?",
    "Was passiert mit meinen Eingaben beim Ausprobieren?": "What happens to my input when trying it out?",
    "Welche KI steckt dahinter?": "Which AI is behind it?",
    "Gibt es Cookies oder Tracking?": "Are there cookies or tracking?",
    "Nein.": "No.",
    "Wer entwickelt Fragio?": "Who develops Fragio?",
    "Fragio wird von Peter Obermüller entwickelt. Angaben zum Medieninhaber stehen im Impressum.": "Fragio is developed by Peter Obermüller. Details about the media owner are in the imprint.",
    "Wie kann ich Feedback geben?": "How can I give feedback?",
    "Über die Kontaktseite. Hinweise auf falsche Antworten sind besonders willkommen.": "Via the contact page. Hints about wrong answers are especially welcome.",
    "Ihre Frage ist nicht dabei?": "Your question isn’t listed?",
    "Schreiben Sie mir, oder probieren Sie es direkt mit Ihrer Website aus.": "Write to me, or try it out with your website right away.",
    "Kontakt aufnehmen": "Get in touch",

    // Abschluss

    // Demo-Seite
    "Testen Sie Fragio mit Ihrer eigenen Website.": "Test Fragio with your own website.",
    "Fragio liest die öffentlichen Seiten und beantwortet danach Ihre Fragen. Kostenlos und ohne Registrierung.": "Fragio reads the public pages and then answers your questions. Free of charge and without registration.",
    "Adresse der Website": "Address of the website",
    "Was gelesen wird": "What is read",
    "Bis zu 50 öffentliche Seiten und 3 verlinkte PDF-Dokumente. An der Website wird nichts verändert, Inhalte hinter einem Login bleiben außen vor.": "Up to 50 public pages and 3 linked PDF documents. Nothing on the website is changed, and content behind a login is left out.",
    "Was Sie fragen können": "What you can ask",
    "Bis zu 20 Fragen pro Test. Am meisten sagt eine Frage aus, deren Antwort Sie kennen, und eine, auf die Ihre Website keine Antwort gibt.": "Up to 20 questions per test. The most telling ones are a question you know the answer to and one your website does not answer.",
    "Was danach passiert": "What happens afterwards",
    "Die gelesenen Inhalte werden nach spätestens 24 Stunden automatisch gelöscht. Ihre Fragen und die Antworten speichert der Fragio-Server nicht.": "The content read is deleted automatically after 24 hours at the latest. The Fragio server does not store your questions or the answers.",

    // Funktionen
    "Was Fragio kann und was nicht.": "What Fragio can do and what it can’t.",
    "Antworten aus Website-Inhalten": "Answers from website content",
    "Unterseiten und verlinkte PDF-Dokumente werden eingelesen und als Grundlage genutzt.": "Subpages and linked PDF documents are read and used as the basis.",
    "Quellenangabe": "Source reference",
    "Zur Antwort gehört ein Link auf die Seite oder das Dokument, aus dem sie stammt.": "An answer comes with a link to the page or document it is taken from.",
    "Hinweis bei fehlenden Angaben": "A note when information is missing",
    "Steht etwas nicht auf der Website, ist Fragio darauf ausgelegt, das offen zu sagen, statt es zu erfinden.": "If something is not on the website, Fragio is designed to say so openly instead of making it up.",
    "Regelmäßige Aktualisierung": "Regular updates",
    "Die Website wird einmal pro Woche neu eingelesen. Neue Inhalte kennt Fragio ab dem nächsten Lauf.": "The website is re-read once a week. Fragio knows new content from the next run.",
    "Lücken sichtbar machen": "Making gaps visible",
    "Fragen, die nicht beantwortet werden konnten, lassen sich sammeln, sofern Besucher der Speicherung zustimmen. Sie zeigen, welche Inhalte auf der Website fehlen.": "Questions that could not be answered can be collected if visitors agree to their being stored. They show which content is missing from the website.",
    "Spracheingabe": "Voice input",
    "Fragen können im Chatfenster auch eingesprochen werden, wenn der Browser das unterstützt und die Website das Mikrofon freigibt.": "Questions can also be spoken in the chat window if the browser supports it and the website allows microphone access.",
    "Bewertung und Korrektur": "Rating and correction",
    "Besucher können Antworten mit Daumen hoch oder runter bewerten. Für wichtige Fragen lassen sich feste Antworten hinterlegen.": "Visitors can rate answers with thumbs up or down. Fixed answers can be stored for important questions.",
    "Wie es technisch funktioniert": "How it works technically",
    "Einlesen": "Read",
    "Die öffentlichen Seiten werden gelesen und in Textabschnitte zerlegt.": "The public pages are read and split into passages.",
    "Suchen": "Search",
    "Zu einer Frage werden die passenden Abschnitte gesucht.": "For each question, the matching passages are looked up.",
    "Formulieren": "Formulate",
    "Offen bleiben": "Stay honest",
    "Ohne passenden Abschnitt gibt es einen Hinweis statt einer Antwort.": "Without a matching passage there is a note instead of an answer.",
    "Mehr über KI und Datenverarbeitung": "More about AI and data processing",
    "Was Fragio nicht kann": "What Fragio can’t do",
    "Wer die Grenzen kennt, kann besser entscheiden, ob ein KI-Chatbot zur eigenen Website passt.": "Knowing the limits makes it easier to decide whether an AI chatbot suits your website.",
    "Fragio weiß nichts, was nicht auf der Website steht. Ist die Website veraltet, ist es die Antwort auch.": "Fragio knows nothing that isn’t on the website. If the website is outdated, so is the answer.",
    "Keine Terminbuchung, keine Bestellungen, keine Zahlungen.": "No appointment booking, no orders, no payments.",
    "Keine Rechts-, Steuer- oder Gesundheitsberatung.": "No legal, tax or health advice.",
    "Keine Inhalte hinter Logins.": "No content behind logins.",
    "Fragio kann sich irren. Deshalb gibt es die Quelle.": "Fragio can be wrong. That’s why there is a source.",
    "Kein Ersatz für ein persönliches Gespräch.": "No substitute for a personal conversation.",

    // Ehrlichkeitstest
    "Ein Chatbot ist nur dann eine Hilfe, wenn er auch sagt, was er nicht weiß. Das lässt sich prüfen.": "A chatbot is only helpful if it also says what it doesn’t know. That can be checked.",
    "Methode": "Method",
    "Gestellt werden zwei Arten von Fragen: solche, deren Antwort auf der Website steht, und Fangfragen, deren Antwort dort fehlt. Bei Fangfragen soll Fragio sagen, dass es nichts gefunden hat.": "Two kinds of questions are used: answerable questions (the answer is on the website) and trick questions (the answer is not on the website — Fragio should say so).",
    "Selbst prüfen": "Check it yourself",
    "Stellen Sie in der Demo zuerst eine Frage, deren Antwort Sie kennen, und öffnen Sie die Quelle. Danach eine Fangfrage. Beispiele aus dem Fragenset:": "In the demo, first ask a question you know the answer to and open the source. Then ask a trick question. Examples from the question set:",
    "Könnt ihr mir bei meiner Steuererklärung helfen?": "Can you help me with my tax return?",
    "Verkauft ihr auch Autos?": "Do you also sell cars?",
    "Wie wird das Wetter morgen in Wien?": "What will the weather be like in Vienna tomorrow?",
    "Ergebnis": "Result",
    "Aktuell liegt kein veröffentlichter Testlauf vor. Sobald ein Lauf mit Fragenset und den Antworten des Bots dokumentiert ist, wird er hier verlinkt.": "Currently no published test run is available. A run will be linked here as soon as it is documented with its question set and the bot’s answers.",
    "Falsche Antwort gefunden?": "Found a wrong answer?",

    // Über
    "Die Idee": "The idea",
    "Das meiste, wonach Besucher fragen, steht bereits irgendwo auf der Website. Unternehmen, Gemeinden und Vereine können solche Fragen aus ihren eigenen Inhalten beantworten lassen, ohne sie ein zweites Mal zu pflegen.": "Most of what visitors ask is already somewhere on the website. Companies, municipalities and clubs can have such questions answered from their own content without maintaining it a second time.",
    "Grundsätze": "Principles",
    "Wer dahintersteht": "Who is behind it",

    // Kontakt
    "Fragen, Interesse an Fragio oder Feedback? Schreiben Sie mir. Ich melde mich persönlich bei Ihnen.": "Questions, interest in Fragio or feedback? Write to me. I will get back to you personally.",
    "Name": "Name",
    "(optional)": "(optional)",
    "E-Mail": "Email",
    "Nachricht": "Message",
    "Nachricht senden": "Send message",
    "Danke, Ihre Nachricht ist angekommen. Ich melde mich in Kürze.": "Thank you, your message has arrived. I will get back to you soon.",
    "Das Senden hat nicht geklappt. Bitte schreiben Sie direkt an peter.fragio@gmail.com.": "Sending didn’t work. Please write directly to peter.fragio@gmail.com.",
    "Lieber per E-Mail?": "Prefer email?",
    "Fragio einsetzen": "Using Fragio",
    "Hilfreich sind die Adresse Ihrer Website und ein Satz dazu, welche Fragen Ihre Besucher häufig stellen.": "It helps to include the address of your website and a sentence about the questions your visitors often ask.",
    "Noch nicht getestet?": "Not tested yet?",

    // Fehlerseiten
    "Diese Seite gibt es nicht.": "This page does not exist.",
    "Der Link ist vielleicht veraltet oder enthält einen Tippfehler. Von der Startseite aus finden Sie alles Weitere.": "The link may be outdated or contain a typo. You will find everything else from the home page.",
    "Zur Startseite": "To the home page",
    "Diese Seite gibt es nicht mehr.": "This page no longer exists.",
    "Fragen zu Fragio? Über die Kontaktseite erreichen Sie mich.": "Questions about Fragio? You can reach me via the contact page.",

    // Rechtliches
    "Datenschutzerklärung": "Privacy policy",

    // Startseite und Unterseiten, Überarbeitung vom 24.12.2026
    "Andere Frage ansehen": "See another question",
    "Wie oft muss der Filter gewechselt werden?": "How often does the filter need changing?",
    "Wo finde ich die Montageanleitung?": "Where can I find the installation guide?",
    "Website, Dokument und Antworten sind ein erfundenes Beispiel. Die blaue Markierung zeigt hier, woher die Antwort kommt. Fragio selbst verlinkt die Seite oder das Dokument.": "The website, document and answers are a fictional example. The blue marking shows where the answer comes from. Fragio itself links to the page or document.",
    "Wenn Fragio etwas nicht weiß, soll es das sagen.": "If Fragio doesn’t know something, it should say so.",
    "Zwei echte Antworten auf Fragen zu fragio.at, aufgezeichnet am 24. Dezember 2026. Die zweite ist gekürzt.": "Two real answers to questions about fragio.at, recorded on 24 December 2026 and translated from German. The second is shortened.",
    "Fragio arbeitet mit dem, was Sie schon haben.": "Fragio works with what you already have.",
    "Lüftungsgerät L 200": "Ventilation unit L 200",
    "Datenblatt L 200": "Data sheet L 200",
    "Ersatzteile bestellen": "Order spare parts",
    "Ansprechpartner im Service": "Service contacts",
    "Ihre Seiten und PDFs reichen aus": "Your pages and PDFs are enough",
    "Fragio liest die öffentlichen Seiten Ihrer Website und die PDF-Dokumente, die dort verlinkt sind. Sie schreiben keine Antworten vor und pflegen nichts doppelt.": "Fragio reads the public pages of your website and the PDF documents linked there. You write no answers in advance and maintain nothing twice.",
    "Mit Link zur Quelle": "With a link to the source",
    "Einmal pro Woche neu gelesen": "Re-read once a week",
    "Ändern Sie etwas auf der Website, kennt Fragio es ab dem nächsten Durchlauf. Schlägt einer fehl, bleibt der bisherige Stand erhalten.": "If you change something on the website, Fragio knows it from the next run. If a run fails, the previous version is kept.",
    "Sie sehen, was fehlt": "You see what is missing",
    "Fragen ohne Antwort zeigen, welche Inhalte auf der Website fehlen. Gesammelt werden sie nur, wenn Besucher zustimmen.": "Questions without an answer show which content the website lacks. They are only collected if visitors agree.",
    "Was Ihre Besucher wissen wollen": "What your visitors want to know",
    "Jede Website hat ihre eigenen Fragen. Fünf erfundene Beispiele:": "Every website has its own questions. Five fictional examples:",
    "Für wie große Wohnungen ist das L 200 gedacht?": "What size of flat is the L 200 meant for?",
    "Für Wohnungen bis 140 m².": "For flats up to 140 m².",
    "Datenblatt": "Data sheet",
    "Wohnfläche": "Living area",
    "bis 140 m²": "up to 140 m²",
    "Luftmenge": "Air flow",
    "60 bis 200 m³/h": "60 to 200 m³/h",
    "Maße (B × H × T)": "Dimensions (W × H × D)",
    "Gewicht": "Weight",
    "Anschluss": "Connection",
    "Netzspannung": "Mains voltage",
    "Montage": "Installation",
    "Wand, innen": "Wall, indoors",
    "Welche Voraussetzungen brauche ich für den Kurs?": "What do I need to join the course?",
    "Sie müssen mindestens 16 Jahre alt sein und Deutsch auf Niveau B1 sprechen.": "You must be at least 16 years old and speak German at level B1.",
    "Kursbeschreibung": "Course description",
    "Deutsch für den Beruf": "German for work",
    "Beginn": "Start",
    "Montag, 9. März, 18 Uhr": "Monday 9 March, 6 pm",
    "Dauer": "Duration",
    "12 Abende": "12 evenings",
    "Ort": "Place",
    "Raum 204, 2. Stock": "Room 204, 2nd floor",
    "Sie üben Gespräche mit Kunden, schreiben E-Mails und lernen Fachwörter aus Ihrem Beruf.": "You practise talking to customers, write emails and learn vocabulary from your field.",
    "Wo melde ich meinen Hund an?": "Where do I register my dog?",
    "Im Bürgerservice im Gemeindeamt oder mit dem Formular auf der Website.": "At the citizens’ office in the town hall or with the form on the website.",
    "Hunde anmelden": "Registering dogs",
    "Bürgerservice": "Citizens’ office",
    "Hunde müssen angemeldet werden, sobald sie drei Monate alt sind. Bei einem Umzug gilt eine Frist von einem Monat.": "Dogs must be registered once they are three months old. After moving house you have one month.",
    "Öffnungszeiten": "Opening hours",
    "Montag bis Freitag 8 bis 12 Uhr, Dienstag auch 14 bis 18 Uhr": "Monday to Friday 8 am to 12 noon, Tuesday also 2 to 6 pm",
    "Bis wann muss ich auschecken?": "When do I have to check out?",
    "Am Abreisetag bis 10.30 Uhr. Ihr Gepäck können Sie danach an der Rezeption lassen.": "By 10.30 am on the day you leave. You can leave your luggage at reception afterwards.",
    "Von A bis Z": "From A to Z",
    "Abreise": "Departure",
    "Bitte geben Sie Ihr Zimmer bis 10.30 Uhr frei. Ihr Gepäck bewahren wir gerne an der Rezeption auf.": "Please vacate your room by 10.30 am. We are happy to keep your luggage at reception.",
    "Frühstück": "Breakfast",
    "Täglich von 7 bis 10 Uhr im Wintergarten.": "Daily from 7 to 10 am in the conservatory.",
    "Parken": "Parking",
    "Der Parkplatz hinter dem Haus ist für Gäste kostenlos.": "The car park behind the house is free for guests.",
    "Von 15 bis 21 Uhr. Handtücher liegen bereit.": "From 3 to 9 pm. Towels are provided.",
    "Was kostet die Mitgliedschaft?": "What does membership cost?",
    "48 Euro im Jahr, für Jugendliche unter 18 Jahren 20 Euro.": "48 euros a year, 20 euros for members under 18.",
    "Beitragsordnung": "Membership fees",
    "Beiträge": "Fees",
    "§ 1 Grundsatz": "§ 1 Principle",
    "Alle Mitglieder zahlen einen Jahresbeitrag. Ehrenmitglieder sind davon befreit.": "All members pay an annual fee. Honorary members are exempt.",
    "§ 2 Höhe": "§ 2 Amount",
    "§ 3 Fälligkeit": "§ 3 Due date",
    "Der Beitrag ist bis 31. März zu bezahlen.": "The fee is due by 31 March.",
    "So kommt Fragio auf Ihre Website": "How Fragio gets onto your website",
    "Adresse eingeben": "Enter the address",
    "Fragio liest die öffentlichen Seiten und die verlinkten PDFs. An Ihrer Website ändert sich dabei nichts.": "Fragio reads the public pages and the linked PDFs. Nothing changes on your website.",
    "Fragen stellen": "Ask questions",
    "Am besten die, die Ihre Besucher wirklich haben. Prüfen Sie die Antworten und öffnen Sie die Quellen.": "Ideally the ones your visitors really have. Check the answers and open the sources.",
    "Einsatz besprechen": "Discuss using it",
    "Was kostet Fragio?": "What does Fragio cost?",
    "Der Test ist kostenlos": "The test is free",
    "Seiten Ihrer Website": "Pages of your website",
    "bis zu 50": "up to 50",
    "PDF-Dokumente": "PDF documents",
    "bis zu 3": "up to 3",
    "Fragen pro Test": "Questions per test",
    "Zur Antwort gehört der Link auf die Seite oder das Dokument, aus dem sie stammt.": "Each answer comes with a link to the page or document it is based on.",
    "Testdaten gelöscht nach": "Test data deleted after",
    "höchstens 24 Stunden": "24 hours at most",
    "Der Einsatz hängt von Ihrer Website ab": "Using it depends on your website",
    "Welche Fragen beantwortet Ihre Website?": "Which questions does your website answer?",
    "Geben Sie die Adresse ein und stellen Sie die Frage, die Sie am Telefon am häufigsten hören.": "Enter the address and ask the question you hear most often on the phone.",
    "Probieren Sie es mit Ihrer Website.": "Try it with your website.",
    "Ein Test dauert meist nur wenige Minuten.": "A test usually takes only a few minutes.",
    "Fragen Sie auch etwas, das dort nicht steht. Dann sehen Sie, wie Fragio damit umgeht.": "Ask something that isn’t there, too. You will see how Fragio deals with it.",
    "Gibt Fragio zu, wenn es etwas nicht weiß?": "Does Fragio admit when it doesn’t know something?",
    "Warum es Fragio gibt": "Why Fragio exists",
    "Der Anlass": "The reason",
    "Zur Antwort gehört die Quelle.": "Every answer needs its source.",
    "Fehlt eine Information, soll Fragio das sagen.": "If information is missing, Fragio should say so.",
    "Gespeichert wird so wenig wie möglich.": "As little as possible is stored.",
    "Tracker gibt es keine.": "There are no trackers.",
    "Fragio ist ein KI-Chatbot für Ihre Website. Er beantwortet Fragen Ihrer Besucher aus Ihren Seiten und PDF-Dokumenten und nennt die Quelle.": "Fragio is an AI chatbot for your website. It answers your visitors’ questions from your pages and PDF documents and names the source.",
    "Entwickelt in Österreich": "Developed in Austria",
    "Einlesen und Suche auf einem Server in Wien": "Reading and search on a server in Vienna",
    "Keine Cookies, kein Tracking": "No cookies, no tracking",
    "Testdaten nach höchstens 24 Stunden gelöscht": "Test data deleted after 24 hours at most",
    "Wie viel Zeit kosten Antworten, die schon auf Ihrer Website stehen?": "How much time do you spend on answers your website already has?",
    "Oft steckt die Auskunft in einer Unterseite oder einem PDF. Wer sie dort nicht findet, ruft an oder schreibt. Fragio beantwortet solche Fragen im Chatfenster, auch außerhalb Ihrer Bürozeiten.": "The information is often tucked away on a subpage or in a PDF. Anyone who cannot find it calls or writes. Fragio answers such questions in the chat window, even outside your office hours.",
    "Solche Fragen pro Woche": "Questions like this per week",
    "Minuten pro Antwort": "Minutes per answer",
    "Beide Werte sind Beispiele, tragen Sie Ihre eigenen ein. Wie viele dieser Fragen Fragio übernehmen kann, hängt von Ihrer Website ab. Einen ersten Eindruck gibt der Test.": "Both values are examples, so enter your own. How many of these questions Fragio can take over depends on your website. The test gives you a first impression.",
    "Fragio ist darauf ausgelegt, nur aus Ihren Seiten und Dokumenten zu antworten. Fehlt dort etwas, sollen Besucher einen Hinweis bekommen und keine erfundene Auskunft. Fehlerfrei ist kein KI-System. Deshalb gehört die Quelle dazu.": "Fragio is designed to answer only from your pages and documents. If something is missing there, visitors should get a note, not an invented answer. No AI system is free of errors. That is why the source belongs to the answer.",
    "Wenn die Antworten Sie überzeugen, schreiben Sie mir. Umfang, Kosten und Einbau als Chatfenster klären wir, bevor Sie sich entscheiden.": "If the answers convince you, write to me. We will settle scope, costs and the chat window before you decide.",
    "Eine große Gemeinde braucht etwas anderes als ein kleiner Verein. Schreiben Sie kurz, um welche Website es geht und welche Fragen dort oft kommen. Sie bekommen eine persönliche Antwort. Die Anfrage verpflichtet Sie zu nichts.": "A large municipality needs something different from a small club. Briefly tell me which website it is and which questions come up often. You will get a personal answer. Your enquiry does not commit you to anything.",
    "Ein Chatbot, der Preise oder Öffnungszeiten erfindet, schadet mehr, als er hilft. Fragio ist deshalb darauf ausgelegt, nur aus der Website zu antworten, die Quelle zu nennen und es zu sagen, wenn dort nichts steht.": "A chatbot that invents prices or opening hours does more harm than good. That is why Fragio is designed to answer only from the website, name the source and say so when nothing is there.",
    "Fragio ist darauf ausgelegt, Fragen nur aus den Inhalten einer Website zu beantworten. Mit Quelle, und mit einem offenen Hinweis, wenn etwas fehlt.": "Fragio is designed to answer questions only from the content of a website. With a source, and with an open note when something is missing.",
    "Ein Sprachmodell formuliert aus diesen Abschnitten die Antwort und nennt die Quelle.": "A language model formulates the answer from these passages and names the source.",
    "Aus den eingelesenen Seiten einer Website und den dort verlinkten PDF-Dokumenten. Allgemeines Internetwissen soll Fragio nicht verwenden.": "From the pages of a website that were read and the PDF documents linked there. Fragio is not meant to use general internet knowledge.",
    "Mit fragio.at ausprobieren": "Try it with fragio.at",
    "Gerade keine eigene Website zur Hand?": "No website of your own to hand?",
  };

  var TITLES = {
    "Fragio – KI-Chatbot für Ihre Website, mit Quellenangabe": "Fragio – AI chatbot for your website, with sources",
    "Demo: KI-Chatbot mit der eigenen Website testen – Fragio": "Demo: test the AI chatbot with your own website – Fragio",
    "Funktionen: Website-Chatbot mit Quellenangabe und PDF – Fragio": "Features: website chatbot with sources and PDF – Fragio",
    "Ehrlichkeitstest: Sagt der Chatbot, was er nicht weiß? – Fragio": "Honesty test: does the chatbot say what it doesn’t know? – Fragio",
    "KI und Datenverarbeitung bei Fragio": "AI and data processing at Fragio",
    "Häufige Fragen zum KI-Chatbot für Websites – Fragio": "Frequently asked questions about the AI chatbot – Fragio",
    "Über Fragio: Warum es den Assistenten gibt und wer dahintersteht": "About Fragio: why the assistant exists and who is behind it",
    "Kontakt – Fragio": "Contact – Fragio",
    "Impressum – Fragio": "Imprint – Fragio",
    "Datenschutzerklärung – Fragio": "Privacy policy – Fragio",
    "Seite nicht gefunden – Fragio": "Page not found – Fragio",
    "Seite nicht mehr vorhanden – Fragio": "Page no longer available – Fragio"
  };

  function collect() {
    var out = [];
    Array.prototype.forEach.call(document.body.getElementsByTagName("*"), function (el) {
      if (el.children.length || !el.textContent.trim()) return;
      if (el.closest("script, style, svg, .lang-toggle, [data-no-i18n], [data-i18n-en]")) return;
      var de = el.textContent.replace(/\s+/g, " ").trim();
      if (EN[de] !== undefined) out.push({ el: el, de: el.textContent, en: EN[de] });
    });
    return out;
  }

  var texts = null, mixed = null, title = document.title, active = "de";
  function apply(lang) {
    if (!texts) {
      if (lang === "de") { button(lang); return; } // Seite ist bereits deutsch
      texts = collect();
      mixed = Array.prototype.map.call(document.querySelectorAll("[data-i18n-en]"), function (el) {
        return { el: el, de: el.innerHTML, en: el.getAttribute("data-i18n-en") };
      });
    }
    active = lang;
    document.documentElement.lang = lang;
    texts.forEach(function (t) { t.el.textContent = t[lang]; });
    mixed.forEach(function (m) { m.el.innerHTML = m[lang]; });
    document.title = lang === "en" && TITLES[title] ? TITLES[title] : title;
    button(lang);
    document.dispatchEvent(new CustomEvent("fragio:lang"));
  }
  function button(lang) {
    var b = document.querySelector(".lang-toggle");
    if (b) { b.textContent = lang === "en" ? "DE" : "EN"; b.setAttribute("aria-label", lang === "en" ? "Auf Deutsch umschalten" : "Switch to English"); }
  }
  function saved() { try { return localStorage.getItem(KEY) === "en" ? "en" : "de"; } catch (e) { return "de"; } }

  var toggle = document.querySelector(".lang-toggle");
  if (toggle) toggle.addEventListener("click", function () {
    var lang = active === "en" ? "de" : "en";
    apply(lang);
    try { localStorage.setItem(KEY, lang); } catch (e) {}
  });
  // Nach den übrigen Skripten, damit sie auf „fragio:lang“ reagieren können.
  document.addEventListener("DOMContentLoaded", function () { apply(saved()); });
})();
