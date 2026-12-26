/**
 * POST /api/demo/start — öffentlicher Self-Service-Demo-Crawl (Onboarding).
 *
 * Ablauf: Besucher gibt eine Website-Adresse ein -> Server crawlt einige
 * öffentliche Seiten -> legt einen kurzlebigen Trial-Bot an (20 Anfragen, 24 h)
 * -> Besucher testet den echten Bot über /api/chat/:botId.
 *
 * Sicherheit (bewusst streng, da von beliebigen Besuchern auslösbar):
 *  - SSRF-Schutz: checkPublicHttpUrl blockt localhost/private IPs/Metadaten.
 *  - Pro-IP-Drossel (in-memory, gleitendes Fenster) gegen Crawl-Spam.
 *  - Globale Obergrenze gleichzeitiger Crawls (Playwright ist ressourcenintensiv).
 *  - Enges Seiten-Budget (DEMO_MAX_PAGES) und hartes Trial-Kontingent (20).
 *  - KEIN Konto, KEIN Login, KEINE Secrets im Client: der Browser bekommt nur
 *    die Bot-ID zurück; der KI-Key bleibt ausschließlich serverseitig (Trial-Key).
 *  - Leere Wissensbasis (Crawl fehlgeschlagen) -> Bot wird sofort wieder gelöscht.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { isFragioOrigin } from "../util/origin.js";
import { checkPublicHttpUrl, hostIsPublic, isAllowedPort } from "../util/url-guard.js";
import {
  DEMO_TENANT_EMAIL,
  getOrCreateSystemTenant,
  createBot,
  deleteBot,
  setCrawlResult,
} from "../db/repo.js";
import { crawlAndIndex } from "../crawler/index.js";
import { expireHits } from "../util/expire-hits.js";

/** Deckt eine komplette kleine/mittlere Firmenwebsite ab, sodass die Demo auch
 *  Produkt-/Modell-/Leistungsseiten einliest (nicht nur Kontakt/Kleinanzeigen).
 *  Die Obergrenze bleibt als Missbrauchs-/DoS-Schutz bestehen, weil der Demo-
 *  Endpoint öffentlich und ohne Login ist — sonst könnte jemand die Demo auf eine
 *  Website mit tausenden Seiten richten. Wichtige Seiten werden im Crawler
 *  priorisiert, falls eine Site das Limit doch überschreitet. */
const DEMO_MAX_PAGES = 50;
/** Höchstens so viele verlinkte PDFs (z. B. Preislisten) für die Vorschau lesen. */
const DEMO_MAX_PDFS = 3;
/** So viele Seiten einer Website gleichzeitig laden (verkürzt die Wartezeit im Test). */
const DEMO_CONCURRENCY = 3;
/** Danach keine neuen Seiten mehr beginnen: lieber mit Teilstand testen als lange warten. */
const DEMO_MAX_CRAWL_MS = 75_000;
/** Danach keine weiteren Seiten mehr aufbereiten: Die Website verspricht höchstens zwei Minuten. */
const DEMO_MAX_TOTAL_MS = 105_000;
/** Test-Kontingent: harte Obergrenze pro Demo-Bot. */
const DEMO_REQUEST_CAP = 20;
/** Lebensdauer: 1 Tag; der Cleanup-Cron löscht Demo-Bots endgültig. */
const DEMO_TRIAL_DAYS = 1;

/** Pro-IP-Drossel: maximal so viele Demo-Crawls je Zeitfenster. */
const IP_MAX_PER_WINDOW = 6;
const IP_WINDOW_MS = 60 * 60 * 1000; // 1 Stunde
/** Globale Obergrenze gleichzeitig laufender Demo-Crawls (Playwright-Last). */
const MAX_CONCURRENT_CRAWLS = 2;

// In-memory Zustand (bewusst nicht in der DB: nur Missbrauchsschutz, Reset bei Neustart ok).
const ipHits = new Map<string, number[]>();
expireHits(ipHits, IP_WINDOW_MS);
let activeCrawls = 0;

function ipThrottled(ip: string): boolean {
  const now = Date.now();
  const hits = (ipHits.get(ip) || []).filter((t) => now - t < IP_WINDOW_MS);
  if (hits.length >= IP_MAX_PER_WINDOW) {
    ipHits.set(ip, hits);
    return true;
  }
  hits.push(now);
  ipHits.set(ip, hits);
  return false;
}

/** Globales Tageslimit (Kosten-/Last-Schutz für die öffentliche Demo). */
const DAILY_MAX_CRAWLS = 150;
let dayKey = "";
let dayCount = 0;
function dailyCrawlsExceeded(): boolean {
  const k = new Date().toISOString().slice(0, 10);
  if (k !== dayKey) {
    dayKey = k;
    dayCount = 0;
  }
  if (dayCount >= DAILY_MAX_CRAWLS) return true;
  dayCount++;
  return false;
}

const BodySchema = z.object({ url: z.string().min(3).max(2048) });

/** Adresse ohne Schema -> https:// voranstellen; danach hart validieren. */
function normalizeInputUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "https://" + trimmed.replace(/^\/+/, "");
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export async function demoRoutes(app: FastifyInstance): Promise<void> {
  app.post("/api/demo/start", async (request: FastifyRequest, reply) => {
    if (!config.liveDemoEnabled) {
      return reply.code(503).send({ error: "Die Live-Demo ist derzeit nicht aktiv." });
    }
    if (!isFragioOrigin(request.headers.origin)) {
      return reply.code(403).send({ error: "Nicht erlaubt." });
    }
    const parsed = BodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Bitte eine gültige Website-Adresse angeben." });
    }

    const normalized = normalizeInputUrl(parsed.data.url);
    const check = checkPublicHttpUrl(normalized);
    if (!check.ok) {
      return reply.code(400).send({ error: check.reason || "Adresse nicht erlaubt." });
    }
    const startUrl = check.normalized || normalized;
    const startParsed = new URL(startUrl);
    if (!isAllowedPort(startParsed) || !(await hostIsPublic(startParsed.hostname))) {
      return reply.code(400).send({
        error: "Diese Adresse ist nicht erreichbar oder nicht öffentlich. Erlaubt sind nur öffentliche Websites (Port 80/443).",
      });
    }

    // Reihenfolge: Abgewiesene Anfragen verbrauchen kein Kontingent. Sonst zählte ein
    // Besucher, der nur auf einen freien Platz wartet, gegen seine eigenen Tests, und
    // ein einzelner gedrosselter Anschluss könnte das Tageslimit für alle aufbrauchen.
    if (activeCrawls >= MAX_CONCURRENT_CRAWLS) {
      return reply.code(503).header("Retry-After", "15").send({
        error: "Gerade laufen mehrere Tests gleichzeitig. Bitte versuchen Sie es in einer Minute noch einmal.",
        code: "busy",
      });
    }
    if (ipThrottled(request.ip)) {
      return reply.code(429).send({
        error: "Von diesem Anschluss wurden gerade mehrere Websites getestet. Bitte versuchen Sie es in einer Stunde noch einmal.",
      });
    }
    if (dailyCrawlsExceeded()) {
      return reply.code(503).send({
        error: "Für heute sind alle Tests vergeben. Bitte versuchen Sie es morgen noch einmal.",
      });
    }

    // Ab hier SSE: Fortschritt streamen, Verbindung offen halten.
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const send = (event: string, data: unknown) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    const domain = domainOf(startUrl);
    const tenantId = getOrCreateSystemTenant(DEMO_TENANT_EMAIL);
    const bot = createBot({
      tenantId,
      name: `Demo · ${domain}`,
      startUrl,
      maxPages: DEMO_MAX_PAGES,
      allowedOrigins: [], // Demo-Chat von der Landingpage aus; Kontingent + TTL begrenzen den Missbrauch.
      trialMode: true,
      trialDays: DEMO_TRIAL_DAYS,
      trialRequestCap: DEMO_REQUEST_CAP,
    });

    activeCrawls++;
    let done = false;
    // Schließt der Besucher die Seite, sofort abbrechen: Der Platz wird für andere frei.
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    try {
      const result = await crawlAndIndex(
        bot,
        (p) => {
          if (p.phase === "crawling" && p.currentUrl) {
            send("progress", { url: p.currentUrl, fetched: p.fetched });
          } else if (p.phase === "indexing") {
            // Nach dem Lesen folgt das Aufbereiten — ohne dieses Signal sähe die Demo
            // in dieser Zeit aus, als wäre sie hängen geblieben.
            send("phase", { phase: "indexing", url: p.currentUrl });
          }
        },
        {
          maxPdfs: DEMO_MAX_PDFS,
          publicOnly: true,
          concurrency: DEMO_CONCURRENCY,
          textOnly: true,
          maxDurationMs: DEMO_MAX_CRAWL_MS,
          maxTotalMs: DEMO_MAX_TOTAL_MS,
          signal: gone.signal,
        },
      );
      setCrawlResult(bot.id, "ok", null);
      done = true;
      send("done", {
        botId: bot.id,
        pageCount: result.pages,
        truncated: result.truncated,
        domain,
        remaining: DEMO_REQUEST_CAP,
      });
    } catch (err) {
      // Leere/gescheiterte Demo nicht liegen lassen -> sofort löschen (nichts bleibt am Server).
      try {
        deleteBot(bot.id);
      } catch {
        /* ignore */
      }
      if (!done) {
        if (!gone.signal.aborted) request.log.warn({ err }, "Demo-Crawl fehlgeschlagen");
        send("error", {
          message:
            "Die Website konnte nicht gelesen werden. Möglicherweise ist sie nicht erreichbar, " +
            "sperrt automatische Zugriffe oder enthält zu wenig Text.",
        });
      }
    } finally {
      activeCrawls = Math.max(0, activeCrawls - 1);
      res.end();
    }
  });
}
