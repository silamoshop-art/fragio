/* Fragio – Demo mit der eigenen Website (testen.html).
 *
 * POST /api/demo/start    → SSE: progress {url} · phase {phase,url} · done {botId,pageCount,domain,remaining} · error {message}
 * POST /api/chat/:botId   → SSE: meta {sources} · token {t} · done {noAnswer} · error {message}
 *
 * Alle Grenzen (erlaubte Adressen, Mengen, Kontingente) setzt der Server durch.
 */
(function () {
  "use strict";
  var F = window.Fragio, esc = F.esc, icon = F.icon;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("demo-form"), input = $("demo-url"), startBtn = $("demo-start");
  var stage = $("demo-stage"), about = $("demo-about"), address = $("demo-address");
  var readsTitle = $("demo-reads-title"), readsInfo = $("demo-reads-info"), readsList = $("demo-reads-list");
  var status = $("demo-status"), log = $("demo-log"), ask = $("demo-ask");
  var askForm = $("demo-ask-form"), question = $("demo-q"), sendBtn = $("demo-send");
  var suggest = $("demo-suggest"), left = $("demo-left"), next = $("demo-next");

  var READ_SILENCE_MS = 120000, ANSWER_SILENCE_MS = 60000, SLOW_MS = 45000, MAX_QUESTIONS = 20;
  var state = { bot: null, host: "", lastUrl: "", asked: [], left: 0, busy: false, view: "idle", pages: {} };

  var TEXT = {
    start: ["Website kostenlos testen", "Test website for free"],
    starting: ["Website wird gelesen …", "Reading website …"],
    reading: ["Fragio liest ", "Fragio is reading "],
    readingHint: ["Das dauert meist unter einer Minute. Bitte lassen Sie die Seite geöffnet.", "This usually takes less than a minute. Please keep this page open."],
    slow: ["Das dauert etwas länger. Umfangreiche Websites brauchen manchmal einige Minuten.", "This is taking a little longer. Large websites sometimes need several minutes."],
    p1: ["Website aufrufen", "Open website"],
    p2: ["Seiten lesen", "Read pages"],
    p3: ["Inhalte aufbereiten", "Prepare content"],
    readsBusy: ["Gelesene Inhalte", "Content read"],
    readsWait: ["Noch keine Seiten", "No pages yet"],
    home: ["Startseite", "Home page"],
    doc: ["Dokument", "Document"],
    failTitle: ["Der Test hat nicht geklappt.", "The test did not work."],
    failRead: ["Die Website konnte nicht gelesen werden.", "The website could not be read."],
    failEmpty: ["Auf dieser Website wurde kein lesbarer Text gefunden. Das kommt vor, wenn Inhalte nur aus Bildern bestehen oder erst nach einer Anmeldung sichtbar sind.", "No readable text was found on this website. This happens when content consists only of images or requires a login."],
    failConn: ["Die Verbindung wurde unterbrochen. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es noch einmal.", "The connection was interrupted. Please check your internet connection and try again."],
    failTime: ["Die Website antwortet zu langsam. Bitte versuchen Sie es später noch einmal oder testen Sie eine andere Adresse.", "The website is responding too slowly. Please try again later or test another address."],
    retry: ["Erneut versuchen", "Try again"],
    ready: ["Fragio ist bereit.", "Fragio is ready."],
    readyText: ["Stellen Sie eine Frage, wie Ihre Besucher sie stellen würden. Probieren Sie auch eine, auf die Ihre Website keine Antwort gibt.", "Ask a question the way your visitors would. Also try one your website does not answer."],
    few: ["Es konnte nur sehr wenig gelesen werden. Die Antworten sind entsprechend begrenzt.", "Only very little could be read, so answers will be limited."],
    waiting: ["Fragio sucht in den gelesenen Inhalten …", "Fragio is searching the content …"],
    source: ["Quelle", "Source"], sources: ["Quellen", "Sources"],
    searched: ["Dafür durchsuchte Seiten", "Pages searched for this"],
    none: ["Keine passende Stelle in den gelesenen Inhalten", "No matching passage in the content read"],
    answerErr: ["Die Antwort konnte nicht erstellt werden. Bitte stellen Sie die Frage noch einmal.", "The answer could not be generated. Please ask the question again."],
    answerTime: ["Die Antwort dauert zu lange. Bitte stellen Sie die Frage noch einmal.", "The answer is taking too long. Please ask the question again."],
    used: ["Alle 20 Testfragen sind gestellt.", "All 20 test questions have been used."]
  };
  // Feste Beschriftungen der Demo (stehen im HTML auf Deutsch).
  var LABELS = [
    ["#demo-stage .chat-head span:last-child", "KI-Assistent", "AI assistant"],
    ["#demo-send", "Fragen", "Ask"],
    ["#demo-reset", "Andere Website testen", "Test another website"],
    ["#demo-caption", "Antworten werden automatisch erzeugt und können fehlerhaft sein. Prüfen Sie wichtige Angaben in der Quelle.", "Answers are generated automatically and may be wrong. Check important details in the source."],
    ["#demo-next p", "Möchten Sie Fragio auf Ihrer Website einsetzen?", "Would you like to use Fragio on your website?"],
    ["#demo-next a", "Über den Einsatz sprechen", "Talk about using Fragio"]
  ];
  function labels() {
    LABELS.forEach(function (l) { document.querySelector(l[0]).textContent = l[F.isEn() ? 2 : 1]; });
    question.placeholder = F.isEn() ? "Your question" : "Ihre Frage";
  }
  function t(key) { return TEXT[key][F.isEn() ? 1 : 0]; }
  function count(n) {
    if (F.isEn()) return n + (n === 1 ? " page or document" : " pages and documents");
    return n + (n === 1 ? " Seite" : " Seiten und Dokumente");
  }
  var SUGGEST = [
    ["Was bieten Sie an?", "What do you offer?"],
    ["Wie kann ich Sie erreichen?", "How can I reach you?"],
    ["Wo finde ich Ihre Preise?", "Where can I find your prices?"],
    ["Welche Unterlagen gibt es zum Herunterladen?", "Which documents can I download?"],
    ["Wann haben Sie geöffnet?", "When are you open?"],
    ["Wer sind meine Ansprechpartner?", "Who can I contact?"]
  ];

  /* ---------- Hilfen ---------- */
  // Gleiche Seite, unterschiedliche Schreibweise: Protokoll, www, Schrägstrich, Anker.
  function key(url) { return String(url).replace(/^https?:\/\/(www\.)?/i, "").replace(/#.*$/, "").replace(/\/$/, "").toLowerCase(); }
  function pathOf(url) {
    try {
      var u = new URL(url), p = u.pathname + u.search;
      try { p = decodeURI(p); } catch (e) {}
      return p === "/" ? t("home") : p;
    } catch (e) { return url; }
  }
  function isPdf(url) { return /\.pdf($|[?#])/i.test(url); }
  function icoFor(url) { return icon(isPdf(url) ? "file" : "page"); }

  function stream(path, body, silenceMs, onEvent) {
    var ctrl = new AbortController(), timer, timedOut = false;
    var alive = function () { clearTimeout(timer); timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, silenceMs); };
    alive();
    return fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal })
      .then(function (res) {
        if (!res.ok || !res.body) {
          return res.json().catch(function () { return {}; }).then(function (j) {
            // Das allgemeine Anfrage-Limit liefert den deutschen Text in „message“.
            var err = new Error("http"); err.status = res.status; err.text = (j.statusCode && j.message) || j.error || "";
            throw err;
          });
        }
        var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
        return (function pump() {
          return reader.read().then(function (r) {
            if (r.done) return;
            alive();
            buf += dec.decode(r.value, { stream: true });
            var parts = buf.split("\n\n"); buf = parts.pop();
            parts.forEach(function (chunk) {
              var ev = "", data = "";
              chunk.split("\n").forEach(function (line) {
                if (line.indexOf("event:") === 0) ev = line.slice(6).trim();
                else if (line.indexOf("data:") === 0) data += line.slice(5).trim();
              });
              if (!data) return;
              var parsed; try { parsed = JSON.parse(data); } catch (e) { return; }
              onEvent(ev, parsed);
            });
            return pump();
          });
        })();
      })
      .catch(function (err) { if (timedOut) err.timeout = true; throw err; })
      .finally(function () { clearTimeout(timer); });
  }

  /* ---------- Ansichten ---------- */
  function show(view) {
    state.view = view;
    stage.hidden = view === "idle";
    about.hidden = view !== "idle";
    status.hidden = view === "ready";
    log.hidden = ask.hidden = $("demo-caption").hidden = view !== "ready";
    var busy = view === "reading";
    startBtn.disabled = busy; input.readOnly = busy;
    startBtn.textContent = busy ? t("starting") : t("start");
  }
  function phases(current, pages, prepared) {
    var row = function (i, label, n) {
      var cls = i < current ? "done" : i === current ? "now" : "";
      return '<li class="' + cls + '"' + (i === current ? ' aria-current="step"' : "") + "><span>" + esc(label) + "</span>" + (n ? "<b>" + n + "</b>" : "") + "</li>";
    };
    return row(1, t("p1")) + row(2, t("p2"), pages) + row(3, t("p3"), prepared);
  }
  function addPage(url) {
    var k = key(url), li = state.pages[k];
    if (!li) {
      li = document.createElement("li");
      li.innerHTML = icoFor(url) + '<span class="u" translate="no"></span>' + (isPdf(url) ? '<span class="st">' + esc(t("doc")) + "</span>" : "");
      li.querySelector(".u").textContent = pathOf(url);
      li.title = url;
      state.pages[k] = li;
      readsList.appendChild(li);
      if (state.view === "reading") readsList.scrollTop = readsList.scrollHeight;
    }
  }
  function fail(message) {
    show("error");
    stage.classList.toggle("no-reads", !readsList.children.length);
    status.innerHTML = '<div class="status" role="alert"><h2>' + esc(t("failTitle")) + "</h2><p>" + esc(message) + '</p><div class="btn-row"><button type="button" class="btn btn-primary" id="demo-retry">' + esc(t("retry")) + "</button></div></div>";
    $("demo-retry").addEventListener("click", function () { input.value = state.lastUrl; start(); });
  }

  /* ---------- Website lesen ---------- */
  function start() {
    if (state.view === "reading" || state.busy) return;
    var res = F.checkUrl(input.value);
    F.showFieldError(form, res.ok ? "" : res.message);
    if (!res.ok) return;

    state.bot = null; state.host = res.host; state.lastUrl = res.value; state.asked = []; state.pages = {};
    readsList.innerHTML = ""; log.innerHTML = ""; next.hidden = true;
    stage.classList.remove("no-reads");
    address.textContent = res.host;
    readsTitle.textContent = t("readsBusy"); readsInfo.textContent = t("readsWait");
    show("reading");
    status.innerHTML = '<div class="status"><h2>' + esc(t("reading") + res.host) + '</h2><p id="demo-hint" role="status">' + esc(t("readingHint")) + '</p><ol class="phases" id="demo-phases">' + phases(1) + "</ol></div>";
    stage.scrollIntoView({ block: "nearest" });

    var pages = 0, prepared = 0, finished = false;
    var slow = setTimeout(function () { var h = $("demo-hint"); if (h) h.textContent = t("slow"); }, SLOW_MS);
    var draw = function (step) { var p = $("demo-phases"); if (p) p.innerHTML = phases(step, pages, prepared); };

    stream("/api/demo/start", { url: res.value }, READ_SILENCE_MS, function (ev, d) {
      if (ev === "progress" && d.url) {
        addPage(d.url); pages = readsList.children.length; readsInfo.textContent = count(pages); draw(2);
      } else if (ev === "phase" && d.phase === "indexing") {
        if (d.url) addPage(d.url);
        prepared++; draw(3);
      } else if (ev === "done") {
        finished = true;
        if (!d.pageCount) return fail(t("failEmpty"));
        state.bot = d.botId; state.left = d.remaining != null ? d.remaining : MAX_QUESTIONS;
        ready(Number(d.pageCount));
      } else if (ev === "error") {
        finished = true; fail(d.message || t("failRead"));
      }
    }).then(function () { if (!finished) fail(t("failConn")); }, function (err) {
      if (finished) return;
      // Vom Server abgelehnte Adresse: Hinweis direkt am Eingabefeld.
      if (err.status === 400) { show("idle"); F.showFieldError(form, err.text || t("failRead")); return; }
      fail(err.timeout ? t("failTime") : err.text || (err.status ? t("failRead") : t("failConn")));
    }).finally(function () { clearTimeout(slow); });
  }
  function ready(n) {
    show("ready");
    readsInfo.textContent = count(readsList.children.length || n);
    log.innerHTML = '<div class="status" role="status"><h2>' + esc(t("ready")) + "</h2><p>" + esc(n <= 2 ? t("few") : t("readyText")) + "</p></div>";
    drawAsk();
    if (window.matchMedia("(pointer: fine)").matches) question.focus({ preventScroll: true });
  }

  /* ---------- Fragen und Antworten ---------- */
  function drawAsk() {
    var over = state.left <= 0;
    suggest.innerHTML = "";
    if (!over && state.asked.length < 3) {
      SUGGEST.map(function (s) { return s[F.isEn() ? 1 : 0]; })
        .filter(function (s) { return state.asked.indexOf(s) < 0; }).slice(0, 3)
        .forEach(function (s) {
          var b = document.createElement("button");
          b.type = "button"; b.textContent = s; b.disabled = state.busy;
          b.addEventListener("click", function () { question.value = s; send(); });
          suggest.appendChild(b);
        });
    }
    suggest.hidden = !suggest.children.length;
    askForm.hidden = over;
    sendBtn.disabled = state.busy;
    left.textContent = over ? t("used") : F.isEn() ? state.left + " of " + MAX_QUESTIONS + " questions left" : "Noch " + state.left + " von " + MAX_QUESTIONS + " Fragen";
  }
  function inline(text) {
    var link = function (u, label) { return '<a href="' + u + '"' + (/^mailto:/.test(u) ? "" : ' target="_blank" rel="noopener nofollow"') + ">" + label + "</a>"; };
    return esc(text)
      .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, function (_m, l, u) { return link(u, l); })
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:])/g, function (_m, p, u) { return p + link(u, u); })
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }
  function blocks(text) {
    var html = "", list = [];
    var flush = function () { if (list.length) { html += "<ul>" + list.join("") + "</ul>"; list = []; } };
    text.split("\n").forEach(function (line) {
      var item = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)/);
      if (item) { list.push("<li>" + inline(item[1]) + "</li>"); return; }
      flush();
      if (line.trim()) html += "<p>" + inline(line.replace(/^#+\s*/, "")) + "</p>";
    });
    flush();
    return html;
  }
  /* Der Server meldet in „meta“ alle durchsuchten Seiten. Als Quelle gilt nur, was
     die Antwort selbst verlinkt und was tatsächlich gelesen wurde. */
  function splitSources(text, meta) {
    var known = {};
    (meta.sources || []).forEach(function (s) { if (/^https?:\/\//.test(s.url || "")) known[key(s.url)] = s; });
    var found = [], seen = {};
    text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_m, label, url) {
      var k = key(url);
      if (!seen[k] && (known[k] || state.pages[k])) { seen[k] = 1; found.push({ url: url, title: label }); }
      return "";
    });
    // Eine Schlusszeile, die nur aus dem Quellenlink besteht, steht schon im Quellenblock.
    var body = found.length ? text.replace(/\n+\s*(?:(?:Quellen?|Sources?)\s*:?\s*)?(?:\[[^\]]+\]\(https?:\/\/[^\s)]+\)[\s,;·|]*)+$/i, "") : text;
    return { body: body.trim() || text, found: found, searched: Object.keys(known).map(function (k) { return known[k]; }) };
  }
  function sourceLinks(label, items) {
    return '<div class="src"><span class="src-label">' + esc(label) + "</span>" + items.map(function (s) {
      return '<a class="src-item" href="' + esc(s.url) + '" target="_blank" rel="noopener nofollow">' + icoFor(s.url) + "<span>" + esc(s.title || pathOf(s.url)) + "</span></a>";
    }).join("") + "</div>";
  }
  function mark(items) {
    Object.keys(state.pages).forEach(function (k) { state.pages[k].classList.remove("is-source"); });
    items.forEach(function (s, i) {
      var li = state.pages[key(s.url)];
      if (!li) return;
      li.classList.add("is-source");
      if (!i) readsList.scrollTop = li.offsetTop - readsList.offsetTop - 60;
    });
  }
  function send() {
    var q = question.value.trim();
    if (state.busy || !state.bot || state.left <= 0) return;
    if (!q) { question.focus(); return; }
    state.busy = true; question.value = "";
    if (!state.asked.length) log.innerHTML = "";
    state.asked.push(q); drawAsk(); mark([]);

    var turn = document.createElement("div"), a;
    turn.className = "turn";
    turn.innerHTML = '<p class="q"></p><div class="a"><p class="waiting">' + esc(t("waiting")) + "</p></div>";
    turn.firstChild.textContent = q; a = turn.lastChild;
    log.appendChild(turn); log.setAttribute("aria-busy", "true");
    var follow = function () {
      if (log.scrollHeight > log.clientHeight + 1) log.scrollTop = turn.offsetTop - log.offsetTop - 24;
      else turn.scrollIntoView({ block: "nearest" });
    };
    follow();

    var text = "", meta = {}, problem = "", end = null;
    stream("/api/chat/" + encodeURIComponent(state.bot), { message: q }, ANSWER_SILENCE_MS, function (ev, d) {
      if (ev === "meta") meta = d;
      else if (ev === "token" && d.t != null) { text += d.t; a.innerHTML = blocks(text); }
      else if (ev === "done") end = d;
      else if (ev === "error") problem = d.message || t("answerErr");
    }).catch(function (err) {
      problem = err.timeout ? t("answerTime") : err.text || (err.status ? t("answerErr") : t("failConn"));
    }).finally(function () {
      if (!problem && (!text.trim() || !end)) problem = t("answerErr");
      if (problem) {
        a.innerHTML = (text ? blocks(text) : "") + '<p class="field-error">' + esc(problem) + "</p>";
        if (!text) question.value = q;
      } else {
        var s = splitSources(text, meta), system = meta.limited || meta.throttled;
        var no = end.noAnswer || meta.answered === false;
        a.innerHTML = blocks(no ? text : s.body);
        if (!system) {
          var extra = document.createElement("div");
          extra.innerHTML = no ? '<p class="src src-none">' + esc(t("none")) + "</p>"
            : s.found.length ? sourceLinks(t(s.found.length > 1 ? "sources" : "source"), s.found)
            : s.searched.length ? sourceLinks(t("searched"), s.searched.slice(0, 3)) : "";
          if (extra.firstChild) turn.appendChild(extra.firstChild);
          if (!no) { mark(s.found); next.hidden = false; }
        }
        state.left = Math.max(0, state.left - 1);
      }
      state.busy = false; log.setAttribute("aria-busy", "false");
      drawAsk(); follow();
      if (window.matchMedia("(pointer: fine)").matches && state.left > 0) question.focus({ preventScroll: true });
    });
  }

  /* ---------- Bedienung ---------- */
  form.addEventListener("submit", function (e) { e.preventDefault(); start(); });
  input.addEventListener("input", function () { if (input.hasAttribute("aria-invalid")) F.showFieldError(form, ""); });
  askForm.addEventListener("submit", function (e) { e.preventDefault(); send(); });
  $("demo-reset").addEventListener("click", function () {
    if (state.busy) return;
    state.bot = null; next.hidden = true; input.value = ""; show("idle");
    window.scrollTo(0, 0); input.focus({ preventScroll: true });
  });
  document.addEventListener("fragio:lang", function () {
    labels();
    if (state.view !== "reading") startBtn.textContent = t("start");
    if (state.view === "ready") drawAsk();
  });

  // Adresse von der Startseite übernehmen. Automatisch gestartet wird nur, wenn der
  // Aufruf von der eigenen Website kommt; ein fremder Link füllt höchstens das Feld aus.
  show("idle");
  var passed = "";
  try {
    passed = new URLSearchParams(location.hash.slice(1)).get("url") || new URLSearchParams(location.search).get("url") || "";
  } catch (e) {}
  if (passed) {
    input.value = passed.slice(0, 300);
    history.replaceState(null, "", location.pathname);
    var own = false;
    try { own = new URL(document.referrer).origin === location.origin; } catch (e) {}
    if (own) start();
  }
})();
