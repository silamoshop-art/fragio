/**
 * Fastify-Server — zentrales Backend.
 *
 * Sicherheit (Schritt 8):
 *  - CORS dynamisch pro Bot: Für Widget-Endpunkte (/api/chat/:botId,
 *    /api/widget/:botId/config) wird der Request-Origin gegen die
 *    Domain-Whitelist des Bots geprüft (nicht "*"). Leere Whitelist => offen.
 *  - Rate-Limiting: pro botId (Chat) bzw. pro IP (Demo/Admin) — Kostenschutz.
 *  - Auth: API-Key pro Tenant (siehe routes/admin.ts).
 */
import Fastify, { type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import multipart from "@fastify/multipart";
import path from "node:path";
import fs from "node:fs";
import { config } from "./config.js";
import { getDb } from "./db/index.js";
import { getBot, ensureOperatorTenant } from "./db/repo.js";
import { sha256 } from "./util/id.js";
import { botIdFromUrl, parseAllowedOrigins, isOriginAllowed, isFragioOrigin } from "./util/origin.js";
import { chatRoutes } from "./routes/chat.js";
import { widgetConfigRoutes } from "./routes/widget-config.js";
import { adminRoutes } from "./routes/admin.js";
import { contactRoutes } from "./routes/contact.js";
import { demoRoutes } from "./routes/demo.js";
import { startCron } from "./cron.js";
// Umbau zur reinen Info-Website: Signup, Kunden-Portal, Stripe-/Lemon-Squeezy-
// Webhooks und der Demo-Endpunkt (Einlesen beliebiger fremder URLs) sind
// entfernt und werden nicht mehr registriert.

/** Sicherheits-Header aller öffentlichen Seiten, auch der Fehlerseiten 404 und 410. */
const PAGE_SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; " +
    "font-src 'self'; " +
    "connect-src 'self'; " +
    "form-action 'self'; " +
    "base-uri 'none'; " +
    "object-src 'none'; " +
    "frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

export async function buildServer() {
  const app = Fastify({
    // Review 2026-11-22 (F-027/NEU-2): trustProxy nur dem lokalen Reverse-Proxy
    // (Caddy auf dem Host, erreicht uns via Docker-Loopback). Vorher `true` →
    // jeder Client konnte via X-Forwarded-For seine IP fälschen und die
    // Pro-IP-Rate-Limits aufheben. Bei zusätzlichem Proxy im Docker-Netz muss
    // dessen CIDR über TRUSTED_PROXIES ergänzt werden (docker-compose.yml setzt es).
    trustProxy: ["127.0.0.1", "::1", ...config.TRUSTED_PROXIES.split(",").map((s) => s.trim()).filter(Boolean)],
    logger: {
      level: config.isProd ? "info" : "debug",
      transport: config.isProd
        ? undefined
        : { target: "pino-pretty", options: { colorize: true } },
    },
  });

  getDb();
  // Einzigen Betreiber-Zugang aus der Env sicherstellen (keine Selbstregistrierung).
  ensureOperatorTenant(config.ADMIN_EMAIL, sha256(config.adminApiKey));

  // --- CORS: pro Request entscheiden (Widget-Endpunkte gegen Bot-Whitelist). ---
  type CorsCb = (err: Error | null, opts: { origin: unknown; credentials?: boolean }) => void;
  await app.register(cors, function () {
    return function (req: FastifyRequest, cb: CorsCb) {
      const reqOrigin = req.headers.origin;
      const botId = botIdFromUrl(req.url || "");
      if (botId) {
        // Harte Sperre: Widget/Chat nur von fragio.at. Fremde Einbettungen abgelehnt.
        if (!isFragioOrigin(reqOrigin)) return cb(null, { origin: false });
        const bot = getBot(botId);
        if (!bot) return cb(null, { origin: false });
        const allowed = parseAllowedOrigins(bot.allowed_origins);
        const ok = isOriginAllowed(reqOrigin, allowed);
        // Bei leerer Whitelist ok=true -> Origin reflektieren (bzw. true, wenn kein Origin).
        return cb(null, { origin: ok ? reqOrigin || true : false, credentials: false });
      }
      // Nicht-Widget (Admin/Demo/Statisch): Origin reflektieren; Auth schützt Admin.
      cb(null, { origin: reqOrigin || true });
    };
  });

  // --- Rate-Limiting: Schlüssel = botId (Chat) bzw. IP (sonst). ---
  // Das öffentliche Chat/Widget bleibt streng limitiert (Kostenschutz). Für die
  // authentifizierten App-Bereiche (Admin-Dashboard, Kunden-Portal) ist das Limit
  // deutlich höher, weil ein einziger Seitenaufruf mehrere Requests parallel feuert
  // — sonst steht der Betreiber beim normalen Klicken ständig an. "Authentifiziert"
  // = trägt einen Authorization-Header; unauth. Zugriffe bleiben streng begrenzt.
  await app.register(rateLimit, {
    max: (req: FastifyRequest) => {
      const url = req.url || "";
      const authed = !!req.headers["authorization"];
      if (authed && url.startsWith("/api/admin/")) return 600; // Betreiber-Dashboard
      if (authed && url.startsWith("/api/portal/")) return 240; // Kunden-Portal
      // Leichte, häufige GETs (Widget-Bootstrap, Tarifliste, Bot-Config) zählen
      // pro Seitenaufruf mehrfach -> großzügiger, sonst 429 beim normalen Klicken.
      if (
        url.startsWith("/api/widget/") ||
        url.startsWith("/api/signup/plans") ||
        url === "/api/widget/site"
      )
        return 300;
      return 120; // öffentlicher Chat + alles Übrige
    },
    timeWindow: "1 minute",
    keyGenerator: (req) => {
      const botId = botIdFromUrl(req.url || "");
      return botId ? `bot:${botId}` : req.ip;
    },
    // errorResponseBuilder muss statusCode setzen, sonst behandelt Fastify die
    // Rückgabe als 500. Wir setzen 429 explizit.
    errorResponseBuilder: (_req, context) => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: `Zu viele Anfragen. Bitte in ${Math.ceil(context.ttl / 1000)}s erneut versuchen.`,
    }),
  });

  // --- Datei-Uploads (Logo): hartes 2-MB-Limit, genau 1 Datei. ---
  await app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 2 } });

  app.get("/health", async () => ({ ok: true, ts: Date.now() }));

  // --- Umbau zur Info-Website: entfernte Seiten (410 Gone) + Weiterleitungen (301). ---
  // 410 statt 404, damit Suchmaschinen die Seiten endgültig austragen.
  const gonePage = path.join(config.repoRoot, "packages", "landing", "public", "410.html");
  const GONE_PATHS = [
    "/signup.html", "/status.html", "/agb.html", "/widerruf.html", "/avv.html",
    "/willkommen.html", "/preview.html", "/privacy.html",
    "/portal", "/portal/", "/ablauf.html",
  ];
  // /ablauf.html bekommt eine 301 (Vorrang, s. u.); hier NICHT doppelt — daher entfernen.
  GONE_PATHS.pop();
  for (const p of GONE_PATHS) {
    app.get(p, (_req, reply) => {
      try {
        const html = fs.readFileSync(gonePage, "utf8");
        return reply.code(410).headers(PAGE_SECURITY_HEADERS).header("Content-Type", "text/html; charset=utf-8").header("X-Robots-Tag", "noindex").send(html);
      } catch {
        return reply.code(410).send("Gone");
      }
    });
  }
  // 301-Weiterleitungen (viele eingehende Links): Preise -> Startseite (Abschnitt Preise), Ablauf -> Funktionen#technik.
  app.get("/preise.html", (_req, reply) => reply.code(301).redirect("/#preise"));
  app.get("/ablauf.html", (_req, reply) => reply.code(301).redirect("/funktionen.html#technik"));

  // Hochgeladene Kunden-Logos unter /logos/. Sicherheits-Header neutralisieren
  // evtl. in SVGs eingebettete Skripte, falls jemand die Datei-URL direkt aufruft.
  const logosDir = path.join(path.dirname(config.DATABASE_PATH), "logos");
  fs.mkdirSync(logosDir, { recursive: true });
  await app.register(fastifyStatic, {
    root: logosDir,
    prefix: "/logos/",
    decorateReply: false,
    setHeaders: (res) => {
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  });

  // Landing-/Onboarding-Seite unter "/". Mit PAGE_SECURITY_HEADERS gehärtet:
  //  - CSP: alles nur von der eigenen Herkunft; Netzwerk-Calls (Demo/Chat) nur
  //    same-origin (connect-src 'self'); Einbetten in fremde Frames verboten.
  //    'unsafe-inline' ist nötig, weil die statischen Seiten Inline-Styles/-Script
  //    nutzen — es werden aber KEINE server-seitig eingefügten Inhalte gerendert,
  //    daher kein Injection-Vektor.
  //  - Kein Sniffing, kein Clickjacking, sparsame Referrer, keine Sensor-APIs.
  await app.register(fastifyStatic, {
    root: path.join(config.repoRoot, "packages", "landing", "public"),
    prefix: "/",
    cacheControl: false, // sonst überschreibt das Plugin den Wert unten mit max-age=0
    setHeaders: (res, filePath) => {
      // Schriften ändern sich nie unter gleichem Namen. Übrige Dateien kurz cachen:
      // sonst zählt jede davon bei jedem Seitenwechsel gegen das Anfrage-Limit pro IP.
      // HTML wird immer geprüft, damit Textänderungen sofort sichtbar sind.
      res.setHeader(
        "Cache-Control",
        filePath.endsWith(".woff2")
          ? "public, max-age=31536000, immutable"
          : /\.(css|js|svg|png|ico)$/.test(filePath)
            ? "public, max-age=600"
            : "public, max-age=0",
      );
      for (const [name, value] of Object.entries(PAGE_SECURITY_HEADERS)) res.setHeader(name, value);
    },
  });
  // Widget-Assets unter /widget/.
  await app.register(fastifyStatic, {
    root: path.join(config.repoRoot, "packages", "widget", "public"),
    prefix: "/widget/",
    decorateReply: false,
  });

  // Optional: gebautes Admin-Dashboard unter /admin/ (nur wenn dist vorhanden).
  const dashboardDist = path.join(config.repoRoot, "packages", "dashboard", "dist");
  if (fs.existsSync(path.join(dashboardDist, "index.html"))) {
    await app.register(fastifyStatic, {
      root: dashboardDist,
      prefix: "/admin/",
      decorateReply: false,
      // Betreiber-Login: nicht in fremde Seiten einbettbar (Clickjacking).
      setHeaders: (res) => {
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "same-origin");
      },
    });
    app.log.info("Admin-Dashboard unter /admin/ verfügbar.");
  }

  // Kunden-Portal (/portal/) entfernt: kein Kunden-Login mehr.

  await app.register(chatRoutes); // auf fragio.at gesperrt
  await app.register(widgetConfigRoutes); // auf fragio.at gesperrt
  await app.register(demoRoutes); // Live-Demo (eigene Website), nur mit LIVE_DEMO_ENABLED
  await app.register(contactRoutes); // Kontaktformular der Info-Website
  await app.register(adminRoutes); // Betreiber-Tool, nur mit ADMIN_API_KEY, nicht verlinkt

  // Custom 404: echte Seitenaufrufe bekommen die gestaltete 404-Seite, API-/App-
  // Pfade weiterhin ein sauberes JSON-404 (keine HTML-Seite an einen fetch-Client).
  const notFoundPage = path.join(config.repoRoot, "packages", "landing", "public", "404.html");
  app.setNotFoundHandler((request, reply) => {
    const url = request.url || "";
    const isApiLike =
      request.method !== "GET" ||
      url.startsWith("/api/") ||
      url.startsWith("/admin/") ||
      url.startsWith("/portal/") ||
      url.startsWith("/logos/") ||
      url.startsWith("/widget/") ||
      url.startsWith("/health");
    const wantsHtml = (request.headers.accept || "").includes("text/html");
    if (isApiLike || !wantsHtml) {
      return reply.code(404).send({ error: "Nicht gefunden.", statusCode: 404 });
    }
    try {
      const html = fs.readFileSync(notFoundPage, "utf8");
      return reply
        .code(404)
        .headers(PAGE_SECURITY_HEADERS)
        .header("Content-Type", "text/html; charset=utf-8")
        .send(html);
    } catch {
      return reply.code(404).send({ error: "Nicht gefunden.", statusCode: 404 });
    }
  });

  return app;
}

const isMain =
  process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, "/")}`).href;

if (isMain) {
  const app = await buildServer();
  app
    .listen({ host: config.HOST, port: config.PORT })
    .then(() => {
      app.log.info(`SiteBot-Backend läuft auf http://${config.HOST}:${config.PORT}`);
      startCron();
    })
    .catch((err) => {
      app.log.error(err);
      process.exit(1);
    });
}
