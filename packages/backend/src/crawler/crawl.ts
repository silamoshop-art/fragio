/**
 * Playwright-basierter Crawler (rendert auch JS-lastige Seiten).
 *
 * - Bleibt auf derselben Origin wie die Start-URL (kein Fremd-Domain-Crawling).
 * - Respektiert robots.txt (robots-parser) für den eigenen User-Agent.
 * - Begrenzt durch maxPages und maxDepth (Kostenschutz / Free-Tier).
 * - BFS über gefundene <a href>-Links.
 */
import { chromium, type Browser, type Page } from "playwright";
import robotsParserImport from "robots-parser";
import { guardedFetch, hostIsPublic, isAllowedPort, readUpTo } from "../util/url-guard.js";

// robots-parser ist ein CommonJS-Modul; unter NodeNext die Aufrufsignatur casten.
const robotsParser = robotsParserImport as unknown as (
  url: string,
  contents: string,
) => { isAllowed(url: string, ua?: string): boolean | undefined };

export const CRAWLER_UA = "SiteBotCrawler/0.1 (+https://fragio.at)";

// Für einen Firmen-Chatbot besonders wertvolle Seiten — werden beim Crawlen
// bevorzugt, damit sie auch bei knappem Seitenlimit sicher indexiert werden.
// Enthält Kontakt-/Über-uns-Muster UND typische Inhalts-/Angebotsseiten
// (Preise, Klassen, Kurse, Leistungen, FAQ), damit z. B. Preislisten sicher vor
// dem Seitenlimit gecrawlt werden.
const KEY_PATH =
  /(kontakt|contact|impressum|imprint|team|ueber|über|about|unternehmen|company|karriere|career|jobs|standort|anfahrt|mitarbeiter|lehr|preis|tarif|kosten|kurs|klasse|f[üu]hrerschein|ausbildung|leistung|angebot|service|produkt|sortiment|modell|model|faq|objekt|immobil)/i;

// GEGENTEIL: Seiten mit geringem Chatbot-Nutzen, die aber oft in großer Zahl (fast
// duplizierte Query-Varianten) verlinkt sind und sonst das Seitenbudget auffressen —
// Termin-/Buchungs-/Kalenderseiten. Werden ganz ans Ende der Queue gestellt UND in
// der Anzahl gedeckelt, damit Inhaltsseiten vorher drankommen (realer Fall sauer.at:
// dutzende /terminuebersicht.X-Varianten verdrängten Preisliste & Klassenseiten).
const LOW_PATH = /(termin|calendar|kalender|buchung|buchen|booking|warenkorb|checkout|cart)/i;
const MAX_LOW_PAGES = 3; // höchstens so viele Kalender-/Buchungsseiten crawlen

// TOP-Priorität: dedizierte Preislisten-/Tarifseiten. Preisfragen gehören zu den
// häufigsten Nutzeranfragen — diese Seiten (und die dort verlinkten Tarif-PDFs)
// MÜSSEN vor dem Seitenlimit gecrawlt werden, sonst fehlt genau die Preisinfo.
const PRICE_PATH = /(preislist|preise|\bpreis\b|tarif|kostenuebersicht|preisuebersicht)/i;

// HOHE Priorität: Kontakt-/Impressum-/Standortseiten. Öffnungszeiten, Adresse und
// Telefonnummer gehören zu den häufigsten Chatbot-Fragen — diese Seiten müssen VOR
// der Flut an Produkt-/Inhaltsseiten gecrawlt werden, sonst kann der Bot bei knappem
// Seitenbudget (v. a. Demo) keine Kontaktfragen beantworten. Teilmenge von KEY_PATH,
// daher VOR KEY_PATH prüfen.
const CONTACT_PATH =
  /(kontakt|contact|impressum|imprint|standort|anfahrt|filiale|oeffnungszeit|öffnungszeit|opening-hours)/i;
// Kontaktseiten sind wertvoll (Öffnungszeiten/Adresse), aber eine ganze
// „/kontakt-service/"-Rubrik kann viele Unterseiten (Newsletter, Anfahrt,
// Mitteilung, Kleinanzeigen …) enthalten, die sonst ALLE vorgezogen werden und
// bei knappem Budget die Produkt-/Inhaltsseiten verdrängen (realer Fall
// jamnik-harmonika.at: 6 /kontakt-service/-Seiten verdrängten die Modell-Seiten).
// Daher deckeln: Impressum + Kontakt/Öffnungszeiten genügen, Rest läuft normal mit.
const MAX_CONTACT_PAGES = 3;

// Grenzen gegen übergroße Websites: Alles Gelesene liegt bis zur Auswertung im Speicher.
const MAX_HTML_CHARS = 15_000_000; // je Seite, größere werden übersprungen
const MAX_TOTAL_HTML_CHARS = 100_000_000; // je Website, danach geht es mit dem Gelesenen weiter
const MAX_LINKS_PER_PAGE = 5_000;
const MAX_URL_CHARS = 2_000;
const MAX_ROBOTS_BYTES = 500_000;

// Nicht jeder Befehl an den Browser hat eine eigene Zeitgrenze. Steckt ein Skript der Seite in
// einer Endlosschleife oder endet der Browser während newPage(), antwortet Playwright nie.
const READ_TIMEOUT_MS = 15_000;
const CLOSE_TIMEOUT_MS = 5_000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Seite antwortet nicht")), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export interface CrawlOptions {
  maxPages?: number;
  maxDepth?: number;
  timeoutMs?: number;
  onProgress?: (info: CrawlProgress) => void;
  /**
   * Öffentliche Demo (beliebige Besucher-URL): JEDE Browser-Anfrage (Seiten,
   * Weiterleitungen, Unterressourcen) wird vor dem Senden zur IP aufgelöst und nur
   * zugelassen, wenn sie öffentlich ist und auf Port 80/443 geht (SSRF-Schutz).
   */
  publicOnly?: boolean;
  /** So viele Seiten gleichzeitig laden (Standard 1). Die Startseite lädt immer allein. */
  concurrency?: number;
  /** Bilder, Videos und Schriften nicht laden: gelesen wird ohnehin nur Text. */
  textOnly?: boolean;
  /** Nach dieser Zeit keine weiteren Seiten mehr beginnen; das Gelesene wird verwendet. */
  maxDurationMs?: number;
  /** Abbruch, z. B. wenn der Besucher die Seite geschlossen hat. */
  signal?: AbortSignal;
}

export interface CrawlProgress {
  fetched: number;
  queued: number;
  currentUrl: string;
}

export interface CrawledPage {
  url: string;
  html: string;
  depth: number;
}

export interface CrawlResult {
  pages: CrawledPage[];
  /** Same-site .pdf-Links (dedupliziert, auf MAX_PDFS begrenzt), für die PDF-Indexierung. */
  pdfUrls: string[];
  /** True, wenn die Zeit- oder Größengrenze erreicht wurde und noch Seiten offen waren. */
  truncated: boolean;
}

// Tracking-/Social-Redirect-Parameter: Solche URLs sind KEINE echten Inhaltsseiten,
// sondern getarnte Weiterleitungen zu Facebook/LinkedIn/Ads o. Ä. — auch wenn sie
// technisch auf der eigenen Domain landen. Werden komplett ignoriert (Prompt 13 #1).
const TRACKING_PARAM =
  /(^|[?&])(fbclid|fbid|gclid|gbraid|wbraid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|trk|trkcampaign|utm_source|utm_medium|utm_campaign|utm_term|utm_content|ref_src|_openstat)=/i;

/**
 * URL normalisieren: nur Fragment entfernen, sonst UNVERÄNDERT lassen (inkl.
 * Trailing-Slash!). Wichtig: Manche Server liefern NUR die verlinkte Form aus —
 * `/kontakt/` funktioniert, `/kontakt` gibt 404 (realer Fall schein-welt.at). Den
 * Slash beim Fetch zu entfernen würde alle Unterseiten in 404 verwandeln. Die
 * Vereinheitlichung von `/x` und `/x/` passiert NUR beim Dedupe (dedupeKey).
 */
function normalizeUrl(raw: string, base: string): string | null {
  try {
    const u = new URL(raw, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    // Häufige nicht-HTML-Endungen überspringen (inkl. Download-Formate wie ICS/
    // Office/CSV — sonst löst page.goto einen Download aus: "Download is starting").
    if (/\.(pdf|jpe?g|png|gif|svg|webp|zip|rar|7z|mp4|mp3|avi|mov|css|js|ico|woff2?|ics|xlsx?|docx?|pptx?|csv|xml|rss)$/i.test(u.pathname)) {
      return null;
    }
    // Download-/Kalender-Export-Parameter verwerfen (lösen ebenfalls Downloads aus
    // bzw. sind reine Kalender-Feeds ohne Inhalt für den Chatbot).
    if (/[?&](calendar|ical|ics|download|export|attachment|dl)=/i.test(u.search)) return null;
    // Tracking-/Social-Redirect-Links verwerfen (auch same-origin getarnt).
    if (u.search && TRACKING_PARAM.test(u.search)) return null;
    // Die Adresse geht bei jedem Treffer als Quelle an die KI.
    return u.href.length > MAX_URL_CHARS ? null : u.href;
  } catch {
    return null;
  }
}

/**
 * Vergleichs-Host ohne führendes "www." (klein). Viele Sites verlinken intern
 * ausschließlich die www-Variante (oder leiten die apex-Domain auf www um). Ohne
 * diese Normalisierung würde der reine `origin`-Vergleich ALLE internen Links als
 * "fremde Domain" verwerfen (realer Fall fahrschule-hoerl.at → nur 1 Seite gecrawlt).
 */
function siteHost(hostname: string): string {
  return hostname.replace(/^www\./i, "").toLowerCase();
}

/**
 * Dedupe-Schlüssel: host (ohne www) + Pfad + Query, protokoll-unabhängig. So wird
 * dieselbe Seite unter www und non-www (bzw. http/https) nicht doppelt gecrawlt.
 */
function dedupeKey(u: string): string {
  try {
    const url = new URL(u);
    // Trailing-Slash für den Vergleich vereinheitlichen (aber NICHT beim Fetch).
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return siteHost(url.hostname) + path + url.search;
  } catch {
    return u;
  }
}

// Max. Anzahl PDFs pro Website (Zeit-/Speicherschutz, Prompt 16 #2). Bewusst
// großzügig: Fahrschulen/Kanzleien hinterlegen oft EIN PDF pro Klasse/Leistung
// (Infozettel, Tarifblätter) — bei zu niedrigem Cap fehlt sonst genau das mit dem
// gesuchten Preis (realer Fall sauer.at: F-Infozettel/Tarifblatt fielen bei 10 raus).
const MAX_PDFS = 25;

/**
 * Erkennt einen SAME-SITE-Link auf eine .pdf-Datei (für die PDF-Indexierung).
 * Gibt die absolute PDF-URL zurück oder null. Fremd-Domain- und Tracking-PDFs
 * werden — wie normale Links — verworfen.
 */
function pdfLinkIfSameSite(href: string, base: string, originHost: string): string | null {
  try {
    const u = new URL(href, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!/\.pdf$/i.test(u.pathname)) return null;
    if (u.search && TRACKING_PARAM.test(u.search)) return null;
    if (siteHost(u.hostname) !== originHost) return null;
    u.hash = "";
    return u.href.length > MAX_URL_CHARS ? null : u.href;
  } catch {
    return null;
  }
}

// Titel typischer Fehler-/404-Seiten: solche Seiten NICHT indexieren (Prompt 13 #2).
const NOT_FOUND_TITLE =
  /(page not found|not found|404|nicht gefunden|seite nicht gefunden|fehler\s*404|error\s*404|no encontrada|introuvable)/i;

async function loadRobots(origin: string, publicOnly = false): Promise<ReturnType<typeof robotsParser>> {
  const robotsUrl = `${origin}/robots.txt`;
  try {
    const init = { headers: { "user-agent": CRAWLER_UA }, signal: AbortSignal.timeout(10000) };
    const res = publicOnly ? await guardedFetch(robotsUrl, init) : await fetch(robotsUrl, init);
    const body = res && res.ok ? (await readUpTo(res, MAX_ROBOTS_BYTES)).data : undefined;
    return robotsParser(robotsUrl, new TextDecoder().decode(body));
  } catch {
    // robots.txt nicht erreichbar -> nichts blockiert.
    return robotsParser(robotsUrl, "");
  }
}

/** Website lesen. Ein Abbruch über opts.signal wirkt sofort, ohne auf den Browser zu warten. */
export async function crawl(startUrl: string, opts: CrawlOptions = {}): Promise<CrawlResult> {
  const aborted = new Promise<never>((_, reject) => {
    const stop = () => reject(new Error("Crawl abgebrochen."));
    opts.signal?.addEventListener("abort", stop, { once: true });
  });
  return Promise.race([crawlSite(startUrl, opts), aborted]);
}

async function crawlSite(startUrl: string, opts: CrawlOptions): Promise<CrawlResult> {
  const maxPages = opts.maxPages ?? 50;
  const maxDepth = opts.maxDepth ?? 3;
  const timeoutMs = opts.timeoutMs ?? 20000;

  const start = normalizeUrl(startUrl, startUrl);
  if (!start) throw new Error(`Ungültige Start-URL: ${startUrl}`);
  const origin = new URL(start).origin;
  // Maßgeblicher Site-Host (ohne www). Wird nach dem Laden der Startseite ggf. auf
  // den finalen Host nach Weiterleitung aktualisiert (apex→www oder Domainwechsel).
  let originHost = siteHost(new URL(start).hostname);

  const robots = await loadRobots(origin, opts.publicOnly);
  const results: CrawledPage[] = [];
  const pdfUrls = new Set<string>(); // same-site PDF-Links (Prompt 16 #2)
  const seen = new Set<string>([dedupeKey(start)]);
  const queue: { url: string; depth: number }[] = [{ url: start, depth: 0 }];
  let htmlChars = 0;
  let lowQueued = 0; // gedeckelte Anzahl Kalender-/Buchungsseiten (LOW_PATH)
  let contactQueued = 0; // gedeckelte Anzahl vorgezogener Kontaktseiten (CONTACT_PATH)

  const concurrency = Math.max(1, opts.concurrency ?? 1);
  const stopAt = opts.maxDurationMs ? Date.now() + opts.maxDurationMs : Infinity;
  let truncated = false;

  let browser: Browser | null = null;
  const onAbort = () => void browser?.close().catch(() => {});
  opts.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ userAgent: CRAWLER_UA });
    if (opts.publicOnly) {
      await context.route("**/*", async (route) => {
        try {
          if (opts.textOnly && /^(image|media|font)$/.test(route.request().resourceType())) {
            return await route.abort("blockedbyclient");
          }
          const u = new URL(route.request().url());
          if (
            (u.protocol === "http:" || u.protocol === "https:") &&
            (!isAllowedPort(u) || !(await hostIsPublic(u.hostname)))
          ) {
            return await route.abort("blockedbyclient");
          }
          await route.continue();
        } catch {
          await route.abort("blockedbyclient").catch(() => {});
        }
      });
    }

    /** Inhalt und Links der geladenen Seite. null = überspringen. */
    const read = async (page: Page, url: string): Promise<{ html: string; hrefs: string[] } | null> => {
      // Fehler-/404-Seiten anhand des Titels erkennen (viele Seiten liefern 200 + „Not Found").
      const title = await page.title().catch(() => "");
      if (title && NOT_FOUND_TITLE.test(title)) {
        console.warn(`  ⚠️  ${url} übersprungen (Fehlerseite: "${title.slice(0, 60)}").`);
        return null;
      }
      const html = await page.content();
      if (html.length > MAX_HTML_CHARS) {
        console.warn(`  ⚠️  ${url} übersprungen (zu groß).`);
        return null;
      }
      // Vom Browser AUFGELÖSTE URLs (a.href) statt roher Attribute — so werden
      // <base>-Tag, relative Pfade und Trailing-Slashes exakt so behandelt, wie
      // der Browser navigieren würde (realer Fall schein-welt.at: <base> + /x/).
      const hrefs = await page.$$eval("a[href]", (as) =>
        as.map((a) => (a as HTMLAnchorElement).href || ""),
      );
      return { html, hrefs: hrefs.slice(0, MAX_LINKS_PER_PAGE) };
    };

    /** Eine Seite laden. null = überspringen (Fehler, 404, Fehlerseite). */
    const visit = async (
      url: string,
      isStart: boolean,
    ): Promise<{ html: string; hrefs: string[] } | null> => {
      const page = await withTimeout(context.newPage(), READ_TIMEOUT_MS).catch(() => null);
      if (!page) return null;
      try {
        const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
        // HTTP-Fehler (404/410/5xx …) -> Seite NICHT indexieren, Links nicht folgen.
        if (response && response.status() >= 400) {
          console.warn(`  ⚠️  ${url} übersprungen (HTTP ${response.status()}).`);
          return null;
        }
        // Beim allerersten (Start-)Seitenaufruf den maßgeblichen Host aus der FINALEN
        // URL nach Weiterleitungen übernehmen (z. B. apex → www) — sonst würden die
        // internen Links danach fälschlich als "fremde Domain" verworfen.
        if (isStart && response) {
          try {
            originHost = siteHost(new URL(response.url()).hostname);
          } catch {
            /* Fallback: originHost unverändert */
          }
        }
        // kurzes Nachladen für JS-gerenderte Inhalte
        await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
        return await withTimeout(read(page, url), READ_TIMEOUT_MS);
      } catch (err) {
        // Einzelne Seite fehlgeschlagen -> überspringen, Crawl fortsetzen.
        if (!opts.signal?.aborted) console.warn(`  ⚠️  ${url} übersprungen: ${(err as Error).message}`);
        return null;
      } finally {
        await withTimeout(page.close(), CLOSE_TIMEOUT_MS).catch(() => {});
      }
    };

    while (queue.length && results.length < maxPages) {
      if (opts.signal?.aborted) throw new Error("Crawl abgebrochen.");
      if (Date.now() > stopAt || htmlChars > MAX_TOTAL_HTML_CHARS) {
        truncated = true;
        break;
      }
      // Solange keine Seite gelesen ist, einzeln laden: Erst die Startseite legt
      // den maßgeblichen Host fest.
      const size = results.length === 0 ? 1 : Math.min(concurrency, maxPages - results.length);
      const batch: { url: string; depth: number }[] = [];
      while (batch.length < size && queue.length) {
        const item = queue.shift()!;
        if (robots.isAllowed(item.url, CRAWLER_UA) === false) continue;
        batch.push(item);
        opts.onProgress?.({ fetched: results.length, queued: queue.length, currentUrl: item.url });
      }
      const isStart = results.length === 0;
      const visits = await Promise.all(batch.map((item) => visit(item.url, isStart)));

      for (let i = 0; i < batch.length; i++) {
        const visited = visits[i];
        if (!visited) continue;
        const { url, depth } = batch[i];
        const { html, hrefs } = visited;
        results.push({ url, html, depth });
        htmlChars += html.length;

        // Links einsammeln (nur wenn noch Tiefe/Budget übrig).
        if (depth < maxDepth && results.length < maxPages) {
          // Vier Prioritäten: Preislisten (TOP) > Inhalts-/Angebotsseiten (KEY_PATH)
          // > Normal > Kalender-/Buchungsseiten (LOW, gedeckelt, zuletzt).
          const pricePriority: { url: string; depth: number }[] = [];
          const contactPriority: { url: string; depth: number }[] = [];
          const priority: { url: string; depth: number }[] = [];
          const normal: { url: string; depth: number }[] = [];
          const low: { url: string; depth: number }[] = [];
          for (const href of hrefs) {
            // Same-site PDF-Links separat sammeln (normalizeUrl verwirft .pdf für
            // die Seiten-Queue). Set dedupliziert; Cap MAX_PDFS.
            if (pdfUrls.size < MAX_PDFS) {
              const pdf = pdfLinkIfSameSite(href, url, originHost);
              if (pdf) pdfUrls.add(pdf);
            }
            const abs = normalizeUrl(href, url);
            if (!abs) continue;
            const key = dedupeKey(abs);
            if (seen.has(key)) continue;
            // Gleiche Site (www egal); verwirft echte Fremd-Domains weiterhin.
            if (siteHost(new URL(abs).hostname) !== originHost) continue;
            // Fehlerhaft ausgezeichnete Links (z. B. href="www.firma.at/x" OHNE
            // Protokoll) werden vom Browser als RELATIV aufgelöst -> der Host landet
            // als Pfadsegment (…/www.firma.at/x) und rekursiert bei jedem Schritt
            // weiter zu 404-Müll. Solche URLs verwerfen.
            const segs = new URL(abs).pathname.toLowerCase().split("/");
            if (segs.includes(originHost) || segs.includes("www." + originHost)) continue;
            seen.add(key);
            const item = { url: abs, depth: depth + 1 };
            // Klassifikation NUR anhand des Pfads (nicht der Query!) — sonst würde
            // z. B. "?fuehrerschein=nein" an einer Kalender-URL fälschlich als
            // Inhaltsseite gelten. LOW zuerst prüfen: Kalender/Buchung gewinnt.
            const path = new URL(abs).pathname.toLowerCase();
            if (LOW_PATH.test(path)) {
              if (lowQueued < MAX_LOW_PAGES) {
                low.push(item);
                lowQueued++;
              }
            } else if (PRICE_PATH.test(path)) {
              pricePriority.push(item);
            } else if (CONTACT_PATH.test(path) && contactQueued < MAX_CONTACT_PAGES) {
              // Nur die ersten paar Kontaktseiten vorziehen; weitere Unterseiten
              // einer großen „/kontakt-service/"-Rubrik laufen normal mit (s. u.),
              // damit sie nicht die Produkt-/Inhaltsseiten verdrängen.
              contactPriority.push(item);
              contactQueued++;
            } else if (KEY_PATH.test(path)) {
              priority.push(item);
            } else {
              normal.push(item);
            }
          }
          // Reihenfolge (vorne -> hinten): Preislisten, Kontakt/Impressum, sonstige
          // Inhaltsseiten, Normal, Kalender zuletzt. Letztes unshift landet ganz vorne.
          queue.unshift(...priority);
          queue.unshift(...contactPriority);
          queue.unshift(...pricePriority);
          queue.push(...normal);
          queue.push(...low);
        }
      }
    }
    if (opts.signal?.aborted) throw new Error("Crawl abgebrochen.");
    // Nach einem Absturz fehlen Seiten: Das Teilergebnis darf kein vollständiges Wissen ersetzen.
    if (!browser.isConnected()) throw new Error("Der Browser wurde beim Lesen beendet.");
  } finally {
    opts.signal?.removeEventListener("abort", onAbort);
    if (browser) await withTimeout(browser.close(), CLOSE_TIMEOUT_MS).catch(() => {});
  }

  return { pages: results, pdfUrls: [...pdfUrls], truncated };
}
