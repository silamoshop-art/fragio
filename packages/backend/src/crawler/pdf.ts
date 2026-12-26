/**
 * Verlinkte PDFs beim Crawlen laden (Prompt 16 #2). Die Auswertung steht in pdf-text.ts.
 *
 * Robustheit: Größenlimit, Signatur-Check, und bei nicht lesbaren PDFs (gescannte
 * Bilder, passwortgeschützt, korrupt) sauberes null statt Exception.
 */
import { checkPublicHttpUrl, guardedFetch, readUpTo } from "../util/url-guard.js";
import { CRAWLER_UA } from "./crawl.js";

/** Obergrenze pro PDF (Speicher-/Zeitschutz). */
export const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

/** PDF laden. null, wenn es nicht erreichbar, zu groß oder kein echtes PDF ist. */
export async function fetchPdf(url: string, publicOnly = false): Promise<Uint8Array | null> {
  if (!checkPublicHttpUrl(url).ok) return null; // SSRF-Schutz

  // Robuster Download mit Retry: der ERSTE fetch direkt nach dem Playwright-Crawl
  // scheitert gelegentlich transient ("fetch failed", undici-Verbindungsrace nach
  // Browser-Shutdown) — dann würde ein reales Preis-PDF verloren gehen. Deshalb
  // bis zu 3 Versuche mit kurzer Wartezeit und Timeout.
  const res = await fetchPdfWithRetry(url, 3, publicOnly);
  if (!res || !res.ok) return null;

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const looksPdf = ct.includes("pdf") || ct.includes("octet-stream") || /\.pdf(\?|$)/i.test(url);
  if (!looksPdf) return null;

  const declared = Number(res.headers.get("content-length") || 0);
  if (declared && declared > MAX_PDF_BYTES) return null;

  try {
    const { data, complete } = await readUpTo(res, MAX_PDF_BYTES);
    return complete && String.fromCharCode(...data.slice(0, 5)) === "%PDF-" ? data : null;
  } catch {
    return null;
  }
}

/** PDF-Download mit bis zu `attempts` Versuchen (transiente Netzfehler abfangen) + Timeout. */
async function fetchPdfWithRetry(url: string, attempts = 3, publicOnly = false): Promise<Response | null> {
  for (let i = 0; i < attempts; i++) {
    try {
      const init = { headers: { "user-agent": CRAWLER_UA }, signal: AbortSignal.timeout(20000) };
      if (publicOnly) return await guardedFetch(url, init); // null = blockiert -> kein Retry nötig
      return await fetch(url, { ...init, redirect: "follow" });
    } catch {
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  return null;
}
