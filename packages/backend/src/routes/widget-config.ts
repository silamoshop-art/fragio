/**
 * Öffentliche Widget-Endpunkte:
 *  - GET /api/widget/:botId/config   Branding + Consent-Infos (AI-Act/DSGVO)
 *  - GET /api/widget/:botId/privacy  Datenschutztext (pro Bot editierbar)
 *
 * Enthalten bewusst KEINE Keys/Origins/Tenant-Daten.
 */
import type { FastifyInstance } from "fastify";
import {
  getBot,
  logConsent,
  suggestedQuestions,
  listBotsByTenant,
  OPERATOR_TENANT_ID,
  getSetting,
} from "../db/repo.js";
import { backendBase } from "../util/embed.js";
import { isFragioOrigin } from "../util/origin.js";
import { config } from "../config.js";
import { CONSENT_NOTICE, defaultPrivacyText } from "../legal/privacy.js";

/** Erlaubte Widget-Positionen (vier Ecken); Legacy 'right'/'left' -> unten. */
export const WIDGET_POSITIONS = ["bottom-right", "bottom-left", "top-right", "top-left"] as const;
export function normalizeWidgetPosition(v: string | null | undefined): string {
  if (v === "right" || !v) return "bottom-right";
  if (v === "left") return "bottom-left";
  return (WIDGET_POSITIONS as readonly string[]).includes(v) ? v : "bottom-right";
}
/** Abstand auf einen sinnvollen Bereich begrenzen (0–400 px). */
export function clampOffset(v: number | null | undefined): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 20;
  return Math.max(0, Math.min(400, Math.round(n)));
}

/** Host aus einer URL (ohne www.), leer bei ungültig. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

interface Branding {
  botName?: string;
  primaryColor?: string;
  greeting?: string;
  logoUrl?: string;
}

const DEFAULTS: Required<Branding> = {
  botName: "Website-Assistent",
  primaryColor: "#4f46e5",
  greeting: "Hallo! Fragen Sie mich etwas zu dieser Website.",
  logoUrl: "",
};

export async function widgetConfigRoutes(app: FastifyInstance): Promise<void> {
  // Harte Sperre (Info-Website): alle Widget-Endpunkte nur von fragio.at.
  app.addHook("preHandler", async (request, reply) => {
    if (!isFragioOrigin(request.headers.origin)) {
      return reply.code(403).send({ error: "Fragio wird nur auf fragio.at bereitgestellt." });
    }
  });

  // Eigener Website-Bot: liefert die Bot-ID für DIESE Domain (Betreiber-Tenant),
  // damit das Widget auf der Fragio-Seite selbst erscheint — ohne fest verdrahtete
  // ID (funktioniert lokal wie live). Reihenfolge: explizite Einstellung
  // "site_widget_bot_id", sonst der aktive Betreiber-Bot, dessen Crawl-Host dem
  // eigenen Host (PUBLIC_BACKEND_URL) entspricht.
  app.get("/api/widget/site", async () => {
    // Umbau: Solange der Live-Demo-Chat abgeschaltet ist, erscheint KEIN Widget
    // (kein Bot zurückgeben -> widget.js rendert nichts).
    if (!config.liveDemoEnabled) return { botId: null };
    const forced = getSetting("site_widget_bot_id");
    if (forced) {
      const b = getBot(forced);
      if (b && b.status === "active") return { botId: b.id };
    }
    const ownHost = hostOf(backendBase());
    if (!ownHost) return { botId: null };
    const bots = listBotsByTenant(OPERATOR_TENANT_ID);
    const match = bots.find(
      (b) => b.status === "active" && !b.trial_mode && hostOf(b.crawl_start_url ?? "") === ownHost,
    );
    return { botId: match ? match.id : null };
  });

  app.get<{ Params: { botId: string } }>("/api/widget/:botId/config", async (request, reply) => {
    const bot = getBot(request.params.botId);
    if (!bot) return reply.code(404).send({ error: "Bot nicht gefunden." });

    let branding: Branding = {};
    try {
      branding = JSON.parse(bot.branding) as Branding;
    } catch {
      branding = {};
    }

    return {
      botId: bot.id,
      status: bot.status,
      botName: branding.botName || DEFAULTS.botName,
      primaryColor: branding.primaryColor || DEFAULTS.primaryColor,
      greeting: branding.greeting || DEFAULTS.greeting,
      logoUrl: branding.logoUrl || DEFAULTS.logoUrl,
      aiNotice: "Dies ist ein KI-Chatbot. Antworten können Fehler enthalten.",
      // Lead-Erfassung + Terminlink (Anforderung A+D)
      leadCapture: !!bot.lead_capture,
      leadIntro:
        bot.lead_intro ||
        "Ich konnte Ihre Frage nicht aus der Website beantworten. Sollen wir uns bei Ihnen melden? Hinterlassen Sie einfach Ihre Kontaktdaten.",
      bookingUrl: bot.booking_url || "",
      // Position der Sprechblase: Ecke + genauer Abstand (px), begrenzt auf 0–400.
      position: normalizeWidgetPosition(bot.widget_position),
      offsetX: clampOffset(bot.widget_offset_x),
      offsetY: clampOffset(bot.widget_offset_y),
      // Consent (DSGVO/AI-Act)
      consentNotice: CONSENT_NOTICE,
      // Review 2026-11-22 (F-032/REC-D-6/P-206): ein einziger Datenschutztext
      // (datenschutz.html). Vorher Verweis auf /privacy.html?bot=…; diese Route
      // ist im Umbau 410 Gone und der Fallback-Text aus legal/privacy.ts
      // (Verantwortlicher=Firma, 90-Tage-Retention, Vertragsgrundlage) passt
      // nicht mehr zur Info-Website.
      privacyUrl: `${backendBase()}/datenschutz.html`,
    };
  });

  // Die (bis zu) drei häufigsten Besucherfragen als Vorauswahl-Chips — bereinigt.
  app.get<{ Params: { botId: string } }>("/api/widget/:botId/top-questions", async (request, reply) => {
    const bot = getBot(request.params.botId);
    if (!bot) return reply.code(404).send({ error: "Bot nicht gefunden." });
    return { questions: suggestedQuestions(bot.id, 3) };
  });

  app.get<{ Params: { botId: string } }>("/api/widget/:botId/privacy", async (request, reply) => {
    const bot = getBot(request.params.botId);
    if (!bot) return reply.code(404).send({ error: "Bot nicht gefunden." });
    let branding: Branding = {};
    try {
      branding = JSON.parse(bot.branding) as Branding;
    } catch {
      branding = {};
    }
    const company = branding.botName || bot.name || "";
    return {
      botName: branding.botName || DEFAULTS.botName,
      privacyText: bot.privacy_text || defaultPrivacyText(company, bot.retention_days),
    };
  });

  // Anonymer Consent-Nachweis: das Widget meldet eine erteilte Zustimmung.
  // Bewusst OHNE personenbezogene Daten (keine IP, kein User-Agent) — nur Bot + Zeit.
  app.post<{ Params: { botId: string } }>("/api/widget/:botId/consent", async (request, reply) => {
    const bot = getBot(request.params.botId);
    if (!bot) return reply.code(404).send({ error: "Bot nicht gefunden." });
    logConsent(bot.id);
    return { ok: true };
  });
}
