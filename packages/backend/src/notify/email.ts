/**
 * E-Mail-Versand (Betreiber-Benachrichtigungen, Support-Weiterleitung, Rechnungen, Mahnungen).
 *
 * Generisches SMTP via nodemailer: Sind SMTP_HOST/SMTP_USER/SMTP_PASS gesetzt
 * (config.smtpEnabled), wird echt verschickt — mit jedem Anbieter (eigenes Postfach,
 * Mailbox.org, Gmail, Resend/Postmark per SMTP …). Fehlt die Konfiguration, fällt der
 * Versand auf einen Log-Stub zurück (Dev/vor Go-Live). Die Aufrufer bleiben identisch.
 */
import nodemailer, { type Transporter } from "nodemailer";
import fs from "node:fs";
import { operatorConfig } from "../config/operator.js";
import { getMailConfig, mailConfigSignature, type MailConfig } from "./mail-config.js";

export interface EmailAttachment {
  filename: string;
  path: string; // lokaler Pfad (z. B. Rechnungs-PDF)
}

/** "Name <mail@x>" -> { name, email }; sonst nur email. */
function parseSender(from: string, fallbackName: string): { name?: string; email: string } {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  if (m) return { name: m[1] || fallbackName || undefined, email: m[2].trim() };
  return { name: fallbackName || undefined, email: from.trim() };
}

/**
 * Versand über die Brevo-HTTPS-API (Port 443) — nötig, wenn der Server ausgehende
 * SMTP-Ports blockiert (z. B. netcup). Wird genutzt, sobald ein API-Key hinterlegt ist.
 */
async function sendViaBrevo(
  mc: MailConfig,
  to: string,
  subject: string,
  body: string,
  attachments: EmailAttachment[],
  replyTo?: string,
): Promise<void> {
  const op = operatorConfig();
  const senderRaw = mc.from || mc.user || op.supportEmail;
  const sender = parseSender(senderRaw, op.name);
  const payload: Record<string, unknown> = {
    sender: sender.name ? { email: sender.email, name: sender.name } : { email: sender.email },
    to: [{ email: to }],
    subject,
    textContent: body,
  };
  if (replyTo) payload.replyTo = { email: replyTo };
  if (attachments.length) {
    payload.attachment = attachments.map((a) => ({
      name: a.filename,
      content: fs.readFileSync(a.path).toString("base64"),
    }));
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": mc.apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Brevo-API ${res.status}: ${txt.slice(0, 300)}`);
  }
  console.log(`✉️  E-Mail an ${to} über Brevo versendet: „${subject}"${attachments.length ? " (mit Anhang)" : ""}`);
}

let _transport: Transporter | null = null;
let _sig = "";
/** Transport aus der EFFEKTIVEN Config bauen; bei Änderung (Admin) neu erzeugen. */
function transport(): Transporter | null {
  const mc = getMailConfig();
  if (!mc.enabled) return null;
  const sig = mailConfigSignature();
  if (_transport && sig === _sig) return _transport;
  _transport = nodemailer.createTransport({
    host: mc.host,
    port: mc.port,
    secure: mc.secure, // true => 465 (implizites TLS), false => STARTTLS auf 587
    auth: { user: mc.user, pass: mc.pass },
    // IPv4 erzwingen: auf Dual-Stack-Servern (z. B. netcup-VPS) versucht Node oft
    // zuerst IPv6; ist der IPv6-Ausgang zum Mailserver nicht sauber geroutet, führt
    // das zu „Connection timeout". Über IPv4 ist SMTP praktisch immer erreichbar.
    // (family wird von nodemailer an net.connect durchgereicht, ist aber nicht typisiert.)
    family: 4,
    // Schnell scheitern statt lange hängen (z. B. wenn der Server ausgehende
    // SMTP-Ports blockiert -> Connection Timeout).
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  } as Parameters<typeof nodemailer.createTransport>[0] & { family: number });
  _sig = sig;
  return _transport;
}

/**
 * Absenderadresse: explizit gesetztes "From", sonst SMTP-User, sonst die
 * Support-Adresse aus der Betreiberkonfiguration (als sinnvoller Fallback).
 */
function fromAddress(): string {
  const mc = getMailConfig();
  if (mc.from) return mc.from;
  const op = operatorConfig();
  const addr = mc.user || op.supportEmail;
  return op.name ? `${op.name} <${addr}>` : addr;
}

export async function sendEmail(
  to: string,
  rawSubject: string,
  body: string,
  attachments: EmailAttachment[] = [],
  replyTo?: string,
): Promise<void> {
  // Review 2026-11-22 (F-073/NEU-7/P-011): Mail-Header-Injection-Schutz.
  // CR/LF/Tabs im Betreff zentral entfernen — wirkt für SMTP und Brevo.
  // Vorher konnte eine Admin-Eingabe (z. B. bot.name mit `\r\nBcc:…`) im Betreff
  // zusätzliche Header einschleusen. 300-Zeichen-Cap gegen übergroße Betreffs.
  const subject = String(rawSubject).replace(/[\r\n\t]+/g, " ").slice(0, 300);
  const mc = getMailConfig();
  // Bevorzugt HTTPS-API (Brevo), falls ein Key hinterlegt ist — umgeht SMTP-Sperren.
  if (mc.apiKey) {
    await sendViaBrevo(mc, to, subject, body, attachments, replyTo);
    return;
  }
  const t = transport();
  if (!t) {
    // Stub-Fallback: nur loggen (kein SMTP konfiguriert).
    const att = attachments.length
      ? `\n    [Anhang: ${attachments.map((a) => a.filename).join(", ")}]`
      : "";
    console.log(
      `✉️  [E-Mail-STUB an ${to}] ${subject}\n` +
        body.split("\n").map((l) => "    " + l).join("\n") +
        att +
        "\n    (SMTP nicht konfiguriert — im Admin unter Einstellungen / E-Mail-Versand eintragen oder SMTP_HOST/SMTP_USER/SMTP_PASS in der .env setzen.)",
    );
    return;
  }
  await t.sendMail({
    from: fromAddress(),
    to,
    replyTo,
    subject,
    text: body,
    attachments: attachments.map((a) => ({ filename: a.filename, path: a.path })),
  });
  console.log(`✉️  E-Mail an ${to} versendet: „${subject}"${attachments.length ? " (mit Anhang)" : ""}`);
}

/** Benachrichtigung an DICH (Betreiber) — an die im Admin gesetzte Empfängeradresse. */
export async function sendOperatorEmail(subject: string, body: string, replyTo?: string): Promise<void> {
  return sendEmail(getMailConfig().notifyEmail, subject, body, [], replyTo);
}

/** Kann überhaupt verschickt werden? Sonst landet eine E-Mail nur im Server-Log. */
export function mailConfigured(): boolean {
  const mc = getMailConfig();
  return Boolean(mc.apiKey) || mc.enabled;
}

/** SMTP-Verbindung prüfen (für einen Health-/Test-Endpoint). Wirft bei Fehlern. */
export async function verifySmtp(): Promise<{ configured: boolean; ok: boolean; error?: string }> {
  const t = transport();
  if (!t) return { configured: false, ok: false };
  try {
    await t.verify();
    return { configured: true, ok: true };
  } catch (e) {
    return { configured: true, ok: false, error: (e as Error).message };
  }
}
