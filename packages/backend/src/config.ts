/**
 * Zentrale Konfiguration, aus Umgebungsvariablen geladen und validiert.
 *
 * Standard-Setup:
 * - Antwort-Generierung: Claude Haiku 4.5 über ANTHROPIC_API_KEY (DEFAULT_ENGINE=anthropic).
 * - Embeddings: lokal In-Process via @xenova/transformers (multilingual-e5-small, 384 Dim).
 * - APP_SECRET verschlüsselt die von Kunden hinterlegten API-Keys (AES-256-GCM).
 *
 * WICHTIG: Die .env wird IMMER aus dem Repo-Root geladen (absoluter Pfad),
 * unabhängig vom aktuellen Arbeitsverzeichnis. So gibt es genau EINE .env als
 * Quelle der Wahrheit (nicht cwd-abhängig — sonst würde je nach Startort mal
 * packages/backend/.env, mal die Root-.env greifen).
 */
import { config as loadDotenv } from "dotenv";
import { z } from "zod";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Projekt-Root relativ zu packages/backend/src -> ../../../
const repoRoot = path.resolve(__dirname, "..", "..", "..");

// .env deterministisch aus dem Repo-Root laden.
loadDotenv({ path: path.join(repoRoot, ".env") });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(3000),

  // Adressen des Reverse-Proxys, dessen X-Forwarded-For geglaubt wird (Komma-Liste, CIDR
  // erlaubt). Loopback gilt immer. Im Docker-Betrieb kommt Caddy über das Bridge-Gateway
  // an (172.16.0.0/12, siehe docker-compose.yml). Fehlt es, haben alle Besucher dieselbe
  // IP und teilen sich ein einziges Anfrage- und Demo-Limit. Nie öffentliche Netze eintragen.
  TRUSTED_PROXIES: z.string().default(""),

  // Öffentliche Basis-URL des Backends (z. B. "https://fragio.at"). Speist ALLE
  // nach außen sichtbaren Links (Widget-Snippet, Vorschau-Link, Portal-/Logo-/
  // Datenschutz-URL, Stripe-Redirects) über util/embed.ts. Ist sie gesetzt, wird
  // sie verwendet; sonst Fallback auf http://localhost:PORT (lokale Entwicklung).
  PUBLIC_BACKEND_URL: z.string().url().optional(),

  // Pfad zur SQLite-DB. Default: <repo>/data/sitebot.sqlite
  DATABASE_PATH: z.string().default(path.join(repoRoot, "data", "sitebot.sqlite")),

  // 32-Byte-Secret (hex oder base64) für AES-256-GCM Verschlüsselung der Kunden-Keys.
  // In Produktion ZWINGEND setzen. Im Dev wird ein flüchtiger Key erzeugt (mit Warnung).
  APP_SECRET: z.string().optional(),

  // --- Einziger Betreiber-Zugang (keine Selbstregistrierung, kein Multi-Admin) ---
  // Der Admin meldet sich im Dashboard mit ADMIN_API_KEY an. In Produktion setzen.
  ADMIN_API_KEY: z.string().optional(),
  ADMIN_EMAIL: z.string().default("admin@sitebot.local"),

  // --- Zahlungen: Stripe-Schalter (Default AUS -> manueller Ablauf) ---
  // "true" => Portal-Tarifklick startet Stripe-Checkout; sonst wird eine Anfrage
  // gespeichert und der Operator schaltet manuell frei. Später nur umlegen.
  STRIPE_ENABLED: z.string().default("false"),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),

  // --- Live-Demo-Chat (Info-Website): Default AUS ---
  // "true" => der frei eingebbare Demo-Chat gegen die fiktive Beispiel-Seite bzw.
  // fragio.at ist aktiv. Solange "false", ist nur die aufgezeichnete Demo sichtbar.
  LIVE_DEMO_ENABLED: z.string().default("false"),

  // --- Zahlungen: Lemon Squeezy (Merchant of Record) — Default AUS ---
  // "true" => Self-Service-Kauf läuft über Lemon-Squeezy-Checkout; USt. übernimmt LS.
  // Variant-IDs = die in Lemon Squeezy angelegten Abo-Produkte je Tarif.
  LEMONSQUEEZY_ENABLED: z.string().default("false"),
  LEMONSQUEEZY_API_KEY: z.string().optional(),
  LEMONSQUEEZY_STORE_ID: z.string().optional(),
  LEMONSQUEEZY_WEBHOOK_SECRET: z.string().optional(),
  LEMONSQUEEZY_VARIANT_STARTER: z.string().optional(),
  LEMONSQUEEZY_VARIANT_BUSINESS: z.string().optional(),
  LEMONSQUEEZY_VARIANT_PRO: z.string().optional(),

  // --- Standard-Engine für die Antwort-Generierung ---
  // "anthropic" (Default): Claude Haiku 4.5 über den Operator-Key ANTHROPIC_API_KEY.
  // "ollama": optionaler lokaler Modus (nur falls Ollama betrieben wird).
  DEFAULT_ENGINE: z.enum(["anthropic", "ollama"]).default("anthropic"),

  // Operator-Anthropic-Key: wird für die Standard-Engine (Haiku 4.5) und – wenn
  // kein separater Trial-Key gesetzt ist – auch für den Trial-Modus verwendet.
  ANTHROPIC_API_KEY: z.string().optional(),

  // --- Embeddings: lokal In-Process via @xenova/transformers (KEIN Ollama nötig) ---
  // Mehrsprachiges Retrieval-Modell (Deutsch-tauglich), 384 Dim. e5 erwartet
  // "query:"/"passage:"-Präfixe (der Embedder setzt sie automatisch, siehe embedder.ts).
  EMBEDDING_MODEL: z.string().default("Xenova/multilingual-e5-small"),
  // Muss zur Ausgabedimension des Modells passen; bei Wechsel wird der Vektor-Index
  // automatisch neu aufgebaut (Bots müssen dann neu gecrawlt werden).
  EMBEDDING_DIM: z.coerce.number().int().positive().default(384),

  // --- Ollama (OPTIONAL, nur wenn DEFAULT_ENGINE="ollama") ---
  OLLAMA_BASE_URL: z.string().url().default("http://127.0.0.1:11434"),
  OLLAMA_CHAT_MODEL: z.string().default("phi3"),

  // --- Auto-Update (Package C): Cron-Ausdruck für den wöchentlichen Recrawl ---
  // Default: Sonntag 03:00. Format: node-cron (min h dom mon dow).
  RECRAWL_CRON: z.string().default("0 3 * * 0"),

  // --- Trial (Schritt 9): eigener, zentral hinterlegter Key ---
  TRIAL_ANTHROPIC_API_KEY: z.string().optional(),
  TRIAL_ANTHROPIC_MODEL: z.string().default("claude-haiku-4-5-20251001"),

  // Standard-Modelle für Bring-your-own-Key Provider (überschreibbar pro Bot später)
  ANTHROPIC_DEFAULT_MODEL: z.string().default("claude-haiku-4-5-20251001"),
  OPENAI_DEFAULT_MODEL: z.string().default("gpt-4o-mini"),
  OPENAI_DEFAULT_EMBED_MODEL: z.string().default("text-embedding-3-small"),

  // --- E-Mail-Versand (SMTP, generisch via nodemailer) ---
  // Sind Host+User+Pass gesetzt, verschickt notify/email.ts echt; sonst nur Log-Stub.
  // Funktioniert mit jedem Anbieter (eigenes Postfach, Mailbox.org, Gmail, Resend/Postmark via SMTP …).
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().default("false"), // "true" => Port 465 (implizites TLS)
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(), // Absender, z. B. "SiteBot <no-reply@deine-domain.at>"

  // --- Backup (Punkt 2 Audit): täglicher SQLite-Snapshot ---
  BACKUP_CRON: z.string().default("0 4 * * *"), // täglich 04:00
  BACKUP_KEEP_DAYS: z.coerce.number().int().positive().default(14),

  // --- Rechnungen (Package D): Firmenkopf des Betreibers (Leistender) ---
  // Platzhalter bis Gewerbe/Steuerberater stehen — jederzeit per Env setzbar.
  INVOICE_ISSUER_NAME: z.string().default("[Dein Firmenname]"),
  INVOICE_ISSUER_ADDRESS: z.string().default("[Straße, PLZ Ort]"),
  INVOICE_ISSUER_VAT: z.string().default("[UID-Nummer / Steuerhinweis]"),
  INVOICE_CURRENCY: z.string().default("EUR"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("❌ Ungültige Umgebungskonfiguration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;

// In Produktion sollte die öffentliche Basis-URL gesetzt sein, sonst erscheinen in
// Snippet/Vorschau-/Portal-Links "localhost"-Adressen statt der echten Domain.
if (env.NODE_ENV === "production" && !env.PUBLIC_BACKEND_URL) {
  console.warn(
    "⚠️  PUBLIC_BACKEND_URL ist in Produktion nicht gesetzt — nach außen sichtbare " +
      "Links (Snippet, Vorschau, Portal) fallen auf http://localhost zurück. " +
      "Bitte PUBLIC_BACKEND_URL=https://deine-domain in der .env setzen.",
  );
}

// APP_SECRET: 32 Bytes aus hex/base64/utf8 ableiten. Pflicht in jeder Umgebung.
// Review-Lauf 2026-11-22 (F-002/F-010): Dev-Fallback entfernt — der frühere
// flüchtige Zufalls-Key machte verschlüsselte Kunden-Keys nach jedem Neustart
// unlesbar und verwischte die Produktionspflicht. Jetzt fail-closed für alle Umgebungen.
import crypto from "node:crypto";
function deriveSecretKey(raw: string | undefined): Buffer {
  if (!raw) {
    console.error("❌ APP_SECRET ist erforderlich (32 Byte hex/base64). Beispiel: openssl rand -hex 32");
    process.exit(1);
  }
  // hex (64 Zeichen) oder base64, sonst als Passphrase via scrypt auf 32 Byte bringen.
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  const b64 = Buffer.from(raw, "base64");
  if (b64.length === 32) return b64;
  return crypto.scryptSync(raw, "sitebot-app-secret-salt", 32);
}

// Admin-Key: in jeder Umgebung Pflicht, kein Dev-Fallback mehr.
// Review-Lauf 2026-11-22 (F-002): der feste String "dev-admin-key" war öffentlich
// bekannt (stand als Default in .env.example). Entfernt, damit kein Deploy ohne
// bewusst gesetzten Key laufen kann.
function deriveAdminKey(raw: string | undefined): string {
  if (raw) return raw;
  console.error("❌ ADMIN_API_KEY ist erforderlich. Beispiel: openssl rand -base64 32");
  process.exit(1);
}

export const config = {
  ...env,
  repoRoot,
  isProd: env.NODE_ENV === "production",
  secretKey: deriveSecretKey(env.APP_SECRET),
  adminApiKey: deriveAdminKey(env.ADMIN_API_KEY),
  stripeEnabled: env.STRIPE_ENABLED === "true",
  liveDemoEnabled: env.LIVE_DEMO_ENABLED === "true",
  lemonSqueezyEnabled:
    env.LEMONSQUEEZY_ENABLED === "true" &&
    !!env.LEMONSQUEEZY_API_KEY &&
    !!env.LEMONSQUEEZY_STORE_ID &&
    !!env.LEMONSQUEEZY_WEBHOOK_SECRET,
  smtpEnabled: !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS),
  smtpSecure: env.SMTP_SECURE === "true",
};

export type AppConfig = typeof config;
