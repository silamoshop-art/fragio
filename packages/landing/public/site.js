/* Fragio – gemeinsames Verhalten aller öffentlichen Seiten. */
(function () {
  "use strict";
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
  var isEn = function () { return document.documentElement.lang === "en"; };
  var esc = function (s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  };
  var icon = function (name) { return '<svg class="icon" aria-hidden="true"><use href="/icons.svg#' + name + '"/></svg>'; };

  // --- Menü auf kleinen Bildschirmen ---
  var toggle = document.querySelector(".nav-toggle");
  var menu = document.getElementById("nav-menu");
  if (toggle && menu) {
    var setNav = function (open) {
      document.body.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    };
    toggle.addEventListener("click", function () {
      var open = !document.body.classList.contains("nav-open");
      setNav(open);
      // Die Menüpunkte stehen im Quelltext vor dem Knopf. Ohne diesen Sprung überginge Tab das Menü.
      if (open) menu.querySelector("a").focus();
    });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setNav(false); });
    document.addEventListener("keydown", function (e) {
      if (!document.body.classList.contains("nav-open")) return;
      if (e.key === "Escape") { setNav(false); toggle.focus(); }
      // Wer mit Tab über das Menü hinausgeht, soll die Seite sehen und nicht das Menü darüber.
      if (e.key === "Tab") setTimeout(function () {
        var el = document.activeElement;
        if (!el || el === document.body || toggle.closest(".site-header").contains(el)) return;
        setNav(false);
        el.scrollIntoView({ block: "nearest" });
      }, 0);
    });
  }

  // --- Website-Adresse prüfen ---
  // Nur eine Hilfe für die Eingabe. Maßgeblich ist immer die Prüfung am Server.
  function checkUrl(raw) {
    var value = String(raw || "").trim();
    if (!value) {
      return { ok: false, message: isEn() ? "Please enter the address of a website." : "Bitte geben Sie die Adresse einer Website ein." };
    }
    var bad = { ok: false, message: isEn() ? "This does not look like a web address. Example: www.your-website.com" : "Das sieht nicht nach einer Website-Adresse aus. Beispiel: www.ihre-website.de" };
    if (/\s/.test(value) || value.indexOf("@") >= 0) return bad;
    var url;
    try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : "https://" + value); } catch (e) { return bad; }
    if (url.protocol !== "http:" && url.protocol !== "https:") return bad;
    if (!/^[^.]+(\.[^.]+)*\.[a-z][a-z0-9-]+\.?$/i.test(url.hostname)) return bad;
    return { ok: true, value: value, host: url.hostname.replace(/^www\./, "") };
  }
  function showFieldError(form, message) {
    var input = form.querySelector(".input"), out = form.querySelector(".field-error");
    if (!out.id) out.id = input.id + "-error";
    if (!input.hasAttribute("data-describedby")) input.setAttribute("data-describedby", input.getAttribute("aria-describedby") || "");
    var base = input.getAttribute("data-describedby");
    out.textContent = message || "";
    out.hidden = !message;
    if (message) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", (out.id + " " + base).trim());
      input.focus();
    } else {
      input.removeAttribute("aria-invalid");
      if (base) input.setAttribute("aria-describedby", base); else input.removeAttribute("aria-describedby");
    }
  }

  // --- Kontaktformular (Kontaktseite und Demo) ---
  // Der Server verwirft still, was unter 3 Sekunden abgeschickt wird (Schutz vor
  // Bots). Wer mit automatisch ausgefüllten Feldern schneller ist, sähe „Danke“,
  // obwohl nichts ankommt. Deshalb wird erst nach dieser Zeit gesendet.
  var MIN_FILL_MS = 3200;
  function contactForm(form, errorBox, onSent) {
    var shownAt = performance.now(), btn = form.querySelector('button[type="submit"]');
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true; errorBox.hidden = true;
      setTimeout(function () {
        fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: form.elements.name ? form.elements.name.value : "", email: form.email.value, message: form.message.value,
            website: form.website.value, fillMs: String(Math.round(performance.now() - shownAt)) }) })
          .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
          .then(function () { form.reset(); onSent(); }, function () { errorBox.hidden = false; })
          .finally(function () { btn.disabled = false; });
      }, Math.max(0, MIN_FILL_MS - (performance.now() - shownAt)));
    });
  }
  window.Fragio = { checkUrl: checkUrl, showFieldError: showFieldError, contactForm: contactForm, esc: esc, icon: icon, isEn: isEn };

  // Startseite: Adresse an die Demo übergeben. Sie steht hinter dem „#“, wird also
  // nicht an den Server übertragen und landet nicht im Zugriffsprotokoll.
  each("form[data-url-form]", function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var res = checkUrl(form.url.value);
      showFieldError(form, res.ok ? "" : res.message);
      if (res.ok) location.href = "/testen.html#url=" + encodeURIComponent(res.value);
    });
    form.url.addEventListener("input", function () { if (form.url.hasAttribute("aria-invalid")) showFieldError(form, ""); });
  });

  // --- Aufwandsrechner auf der Startseite: rechnet nur im Browser ---
  var calcN = document.getElementById("calc-n"), calcM = document.getElementById("calc-m"), calcOut = document.getElementById("calc-out");
  if (calcOut) {
    var calc = function () {
      var n = parseFloat(calcN.value), m = parseFloat(calcM.value), en = isEn();
      if (!(n >= 0 && m >= 0)) { calcOut.textContent = en ? "Please enter two numbers" : "Bitte zwei Zahlen eingeben"; return; }
      // Größere Werte im Feld selbst begrenzen, damit Eingabe und Ergebnis zusammenpassen.
      if (n > 9999) calcN.value = n = 9999;
      if (m > 999) calcM.value = m = 999;
      var h = n * m * 52 / 60;
      h = h < 10 ? Math.round(h * 10) / 10 : Math.round(h);
      calcOut.textContent = h.toLocaleString(en ? "en-GB" : "de-AT") + (en ? (h === 1 ? " hour a year" : " hours a year") : (h === 1 ? " Stunde im Jahr" : " Stunden im Jahr"));
    };
    // Beim Laden nicht rechnen: Das Ergebnis der Startwerte steht schon im HTML, und die
    // erste Zahlenformatierung kostet auf Handys spürbar Zeit vor der ersten Anzeige.
    calcN.addEventListener("input", calc); calcM.addEventListener("input", calc);
    document.addEventListener("fragio:lang", calc);
  }

  // --- Beispiel auf der Startseite ---
  // Jede Frage öffnet links die Seite oder das Dokument, aus dem die Antwort stammt.
  var EXAMPLES = {
    wartung: {
      q: ["Wie oft muss der Filter gewechselt werden?", "How often does the filter need changing?"],
      a: ["Laut Wartungsplan alle sechs Monate. Das ganze Gerät wird einmal im Jahr von einem Fachbetrieb gewartet.", "According to the maintenance schedule, every six months. The whole unit is serviced once a year by a specialist."],
      src: "Wartungsplan L 200", icon: "file", view: "doc"
    },
    docs: {
      q: ["Wo finde ich die Montageanleitung?", "Where can I find the installation guide?"],
      a: ["Auf der Produktseite unter „Downloads“. Dort liegen auch das Datenblatt und der Wartungsplan.", "On the product page under “Downloads”. The data sheet and the maintenance schedule are there too."],
      src: "Lüftungsgerät L 200", icon: "page", view: "site"
    },
    farbe: {
      q: ["Gibt es das Gerät auch in Schwarz?", "Is the unit also available in black?"],
      a: ["Das kann ich anhand der Website nicht beantworten. Zu Farben steht dort nichts.", "I cannot answer that from the website. It says nothing about colours."],
      view: "site"
    }
  };
  var log = document.getElementById("beispiel-log");
  if (log) {
    var current = "wartung";
    var showView = function (name) {
      each("#beispiel [data-view]", function (el) { el.hidden = el.getAttribute("data-view") !== name; });
      each("#beispiel [data-tab]", function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-tab") === name ? "true" : "false"); });
    };
    var render = function () {
      var ex = EXAMPLES[current], l = isEn() ? 1 : 0;
      log.innerHTML = '<p class="q">' + esc(ex.q[l]) + '</p><div class="a"><p>' + esc(ex.a[l]) + "</p></div>" +
        (ex.src
          ? '<div class="src"><span class="src-label">' + (l ? "Source" : "Quelle") + '</span><span class="src-item">' + icon(ex.icon) + esc(ex.src) + "</span></div>"
          : '<p class="src src-none">' + (l ? "No matching passage on the website" : "Keine passende Stelle auf der Website") + "</p>");
      each("#beispiel [data-src]", function (el) { el.classList.toggle("is-source", el.getAttribute("data-src") === current); });
      each("#beispiel-fragen .pick", function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-ex") === current ? "true" : "false"); });
    };
    each("#beispiel-fragen .pick", function (b) {
      b.addEventListener("click", function () { current = b.getAttribute("data-ex"); render(); showView(EXAMPLES[current].view); log.focus({ preventScroll: true }); });
    });
    each("#beispiel [data-tab]", function (b) { b.addEventListener("click", function () { showView(b.getAttribute("data-tab")); }); });
    render();
    document.addEventListener("fragio:lang", render);
  }

  // --- Einsatzbereiche: immer genau ein Beispiel offen ---
  each("#faelle .case > button", function (b) {
    b.addEventListener("click", function () {
      each("#faelle .case", function (c) {
        var open = c === b.parentNode;
        c.classList.toggle("is-open", open);
        c.firstElementChild.setAttribute("aria-expanded", open ? "true" : "false");
      });
      // Auf dem Handy klappt darüber etwas zu: angetippte Frage im Blick behalten.
      var top = b.getBoundingClientRect().top;
      if (top < 80 || top > window.innerHeight * 0.7) window.scrollBy(0, top - 100);
    });
  });

  // --- Preise: erscheinen erst, wenn sie in preise.config.js freigegeben sind ---
  var preise = window.FRAGIO_PREISE, box = document.getElementById("tarife");
  if (box && preise && preise.veroeffentlicht === true && preise.tarife && preise.tarife.length) {
    box.innerHTML = preise.tarife.map(function (t) {
      return "<div><h3>" + esc(t.name) + '</h3><p class="plan-price">' + esc(t.preis) + "</p>" +
        (t.einheit ? '<p class="form-hint" style="margin-top:0">' + esc(t.einheit) + "</p>" : "") +
        (t.text ? "<p>" + esc(t.text) + "</p>" : "") +
        '<ul class="rows">' + (t.merkmale || []).map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul></div>";
    }).join("");
    box.hidden = false;
  }

  // --- Untere Abschnitte fertig berechnen ---
  // site.css stellt sie am Handy während des Ladens zurück. Danach kommen sie im Leerlauf der Reihe
  // nach dran, damit zum Beispiel Aufnahmen der ganzen Seite keine leeren Flächen zeigen.
  if (window.requestIdleCallback) window.addEventListener("load", function () {
    var rest = Array.prototype.slice.call(document.querySelectorAll("main > .section"));
    requestIdleCallback(function next() {
      var section = rest.shift();
      if (!section) return;
      section.style.contentVisibility = "visible";
      requestIdleCallback(next);
    });
  });

  // --- Eigener Assistent auf fragio.at ---
  // Existiert für diese Domain ein Betreiber-Bot, erscheint das Chatfenster unten
  // rechts. Nicht auf der Testseite, die hat ihre eigene Demo.
  if (/testen(\.html)?$/.test(location.pathname)) return;
  fetch("/api/widget/site")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.botId || document.querySelector("script[data-bot-id]")) return;
      var s = document.createElement("script");
      s.src = "/widget/widget.js";
      s.setAttribute("data-bot-id", d.botId);
      s.async = true;
      document.body.appendChild(s);
    })
    .catch(function () {});
})();
