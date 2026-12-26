/**
 * Kontaktformular der Info-Website (Umbau). Kein externer Dienst: die Nachricht
 * wird über den eigenen Server an das Betreiber-Postfach zugestellt (sendOperatorEmail,
 * Ziel = in der Mail-Konfiguration hinterlegte Adresse, z. B. peter.fragio@gmail.com).
 *
 * Schutz ohne Tracker/CAPTCHA:
 *  - Honeypot-Feld `website`: ausgefüllt => still verwerfen (so tun als ob ok).
 *  - Zeitsperre: Absenden < 3 s nach Laden (nur wenn `ts` gesetzt) => verwerfen.
 *  - Rate-Limit pro IP-Hash (zusätzlich zum globalen Limit).
 *  - Nur von fragio.at (isFragioOrigin).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { mailConfigured, sendOperatorEmail } from "../notify/email.js";
import { isFragioOrigin } from "../util/origin.js";
import { sha256 } from "../util/id.js";
import { config } from "../config.js";
import { expireHits } from "../util/expire-hits.js";

/**
 * IP gesalzen hashen — gleiches Schema wie in routes/chat.ts (hashIp).
 * Review 2026-11-22 (F-029/REC-D-3/P-010): vorher hier `sha256(request.ip)` ohne
 * Salt, der Datenschutztext behauptete aber „gesalzener Hash". Jetzt konsistent.
 */
function hashIp(ip: string | undefined): string {
  return sha256(config.secretKey.toString("hex") + "|sitebot-ip|" + (ip || ""));
}

const MIN_FILL_MS = 3000;
// Einfaches In-Memory-Rate-Limit: höchstens 5 Nachrichten pro IP-Hash je Stunde.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();
expireHits(hits, WINDOW_MS);

function rateLimited(ipHash: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ipHash) || []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_WINDOW) {
    hits.set(ipHash, arr);
    return true;
  }
  arr.push(now);
  hits.set(ipHash, arr);
  return false;
}

/** Antwortseite für Besucher ohne JavaScript. Enthält nie Eingaben, nur feste Texte. */
const resultPage = (title: string, text: string): string => `<!doctype html><html lang="de"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" /><title>${title} – Fragio</title>
<link rel="stylesheet" href="/site.css" /></head><body>
<main id="main"><section class="section"><div class="wrap">
<h1>${title}</h1>
<p class="lead" style="margin-top:18px">${text}</p>
<p style="margin-top:24px"><a href="/">Zur Startseite</a></p>
</div></section></main></body></html>`;

export async function contactRoutes(app: FastifyInstance): Promise<void> {
  // Zusätzlich zu JSON auch klassische Formular-Posts (ohne JavaScript) annehmen.
  app.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_req, body, done) => {
      try {
        const obj: Record<string, string> = {};
        for (const [k, v] of new URLSearchParams(body as string)) obj[k] = v;
        done(null, obj);
      } catch (e) {
        done(e as Error, undefined);
      }
    },
  );

  app.post("/api/contact", async (request, reply) => {
    if (!isFragioOrigin(request.headers.origin)) {
      return reply.code(403).send({ error: "Nur auf fragio.at verfügbar." });
    }
    const isForm = (request.headers["content-type"] || "").includes("x-www-form-urlencoded");
    const parsed = z
      .object({
        name: z.string().max(120).optional(),
        email: z.string().email().max(200),
        message: z.string().min(1).max(2000),
        website: z.string().optional(), // Honeypot
        // Review 2026-11-22 (F-020/P-107): Client-Delta (ms seit Formular-Load,
        // monotone performance.now()-Uhr) statt Client-Timestamp. Keine
        // Server/Client-Uhr-Vermischung mehr.
        fillMs: z.string().optional(),
      })
      .safeParse(request.body);

    const ok = () =>
      isForm
        ? reply
            .code(200)
            .header("Content-Type", "text/html; charset=utf-8")
            .send(resultPage("Danke, Ihre Nachricht ist angekommen.", "Ich antworte, so schnell es geht."))
        : reply.send({ ok: true });
    const fail = (code: number, error: string) =>
      isForm
        ? reply
            .code(code)
            .header("Content-Type", "text/html; charset=utf-8")
            .send(
              resultPage(
                "Das Senden hat nicht geklappt.",
                `${error} Sie können auch direkt an peter.fragio@gmail.com schreiben.`,
              ),
            )
        : reply.code(code).send({ error });

    if (!parsed.success) {
      return fail(400, "Bitte E-Mail und Nachricht angeben.");
    }
    const d = parsed.data;

    // Honeypot ausgefüllt -> still verwerfen (nach außen "ok").
    if (d.website && d.website.trim()) return ok();
    // Zu schnell abgeschickt -> verwerfen. Reines Client-Delta (keine Uhr-Vermischung,
    // behebt stille Verwerfung bei Uhr-Drift F-020). Ohne JS bleibt das Feld leer.
    if (d.fillMs) {
      const ms = Number(d.fillMs);
      if (Number.isFinite(ms) && ms >= 0 && ms < MIN_FILL_MS) return ok();
    }

    const ipHash = hashIp(request.ip);
    if (rateLimited(ipHash)) {
      return fail(429, "Zu viele Nachrichten. Bitte versuchen Sie es später noch einmal.");
    }

    const subject = "Fragio-Kontakt: neue Nachricht";
    const body =
      `Neue Nachricht über das Kontaktformular (fragio.at):\n\n` +
      `Name: ${d.name?.trim() || "(nicht angegeben)"}\n` +
      `E-Mail: ${d.email.trim()}\n\n` +
      `${d.message.trim()}\n`;
    // Ohne Mailversand nie „angekommen“ melden: Die Anfrage wäre sonst unbemerkt verloren.
    if (!mailConfigured()) {
      request.log.error("Kontaktformular: E-Mail-Versand ist nicht konfiguriert.");
      return fail(502, "Nachricht konnte nicht zugestellt werden.");
    }
    try {
      await sendOperatorEmail(subject, body, d.email.trim());
    } catch (e) {
      request.log.error(e);
      return fail(502, "Nachricht konnte nicht zugestellt werden.");
    }
    return ok();
  });
}
