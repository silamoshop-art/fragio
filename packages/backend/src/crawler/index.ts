/**
 * Crawl-&-Index-Orchestrierung: URL rein -> Wissensbasis in der DB raus.
 *
 * Ablauf pro Bot:
 *   crawl() -> IsolatedExtractor -> chunkText() -> embedForIndex() -> repo.replaceBotKnowledge()
 *
 * Embeddings laufen über den lokalen Provider (siehe llm/types.ts). Die bestehende
 * Wissensbasis des Bots wird erst ersetzt, wenn die neue vollständig ist.
 */
import { crawl, type CrawlProgress } from "./crawl.js";
import { fetchPdf } from "./pdf.js";
import { estimateTokens } from "./extract.js";
import { IsolatedExtractor } from "./isolated-extractor.js";
import { chunkText } from "./chunk.js";
import { embedForIndex } from "../llm/embedder.js";
import type { BotRow, PageKnowledge } from "../db/repo.js";
import { replaceBotKnowledge, setLastCrawledAt } from "../db/repo.js";
import { sha256 } from "../util/id.js";

/**
 * Obergrenze Chunks pro Seite — ADAPTIV nach Gesamtseitenzahl.
 *
 * Zweck des Caps: verhindern, dass eine einzelne sehr lange Seite die Wissensbasis
 * dominiert und Inhalte anderer Seiten in der Suche verdrängt. Bei One-Pagern (fast
 * der ganze Inhalt — inkl. Preistabellen — liegt auf EINER Seite) war der frühere
 * feste Wert 8 fatal: er warf >50 % des Inhalts weg (realer Fall fahrschule-hoerl.at:
 * B17-Preis lag in Chunk 16 und wurde abgeschnitten). Deshalb: wenige Seiten -> viele
 * Chunks erlaubt; viele Seiten -> strenger, damit keine Seite dominiert.
 */
function maxChunksPerPage(totalPages: number): number {
  if (totalPages <= 3) return 60; // im Wesentlichen ein One-Pager -> (fast) alles behalten
  if (totalPages <= 10) return 25;
  return 12;
}

/** Lesbarer Titel aus einer PDF-URL, mit "(PDF)"-Kennzeichnung als Quelle. */
function pdfTitleFromUrl(url: string): string {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
    const base = name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim();
    return (base || "Dokument") + " (PDF)";
  } catch {
    return "Dokument (PDF)";
  }
}

// Rechtliche Boilerplate-Seiten NICHT indexieren: Datenschutz/AGB/Cookies etc.
// sind lang, selten Support-Themen und "kapern" die Suche (sie reden über
// E-Mail/Kontakt/Daten und verdrängen die echte Kontakt-/Impressum-Seite).
// Das Impressum bleibt drin (enthält die echten Kontaktdaten).
const SKIP_INDEX_PATH =
  /(datenschutz|privacy|datenschutzerkl|agb|gesch\S{0,4}ftsbedingung|terms|nutzungsbedingungen|widerruf|cookie|gtc)/i;

export interface IndexProgress extends CrawlProgress {
  phase: "crawling" | "indexing" | "done";
  chunks: number;
}

export interface IndexResult {
  /** Zeit- oder Größengrenze erreicht: Es gab noch weitere Seiten. */
  truncated: boolean;
  pages: number;
  chunks: number;
}

export interface CrawlIndexOptions {
  /** Obergrenze zu indexierender PDFs (z. B. Demo-Crawl) — bounded Ressourcen. */
  maxPdfs?: number;
  /** Öffentliche Demo: SSRF-gehärteter Crawl (aufgelöste IP + Port-Prüfung je Anfrage). */
  publicOnly?: boolean;
  /** Nur Demo: schneller lesen, siehe CrawlOptions. */
  concurrency?: number;
  textOnly?: boolean;
  maxDurationMs?: number;
  /** Nach dieser Gesamtzeit keine weiteren Seiten mehr aufbereiten; das Fertige wird verwendet. */
  maxTotalMs?: number;
  signal?: AbortSignal;
}

/** So viele Seiten werden immer aufbereitet, auch wenn die Gesamtzeit schon abgelaufen ist. */
const MIN_PAGES = 10;

export async function crawlAndIndex(
  bot: BotRow,
  onProgress?: (p: IndexProgress) => void,
  opts?: CrawlIndexOptions,
): Promise<IndexResult> {
  const extractor = new IsolatedExtractor();
  try {
    return await readAndIndex(bot, extractor, onProgress, opts);
  } finally {
    extractor.close();
  }
}

async function readAndIndex(
  bot: BotRow,
  extractor: IsolatedExtractor,
  onProgress?: (p: IndexProgress) => void,
  opts?: CrawlIndexOptions,
): Promise<IndexResult> {
  if (!bot.crawl_start_url) throw new Error("Bot hat keine crawl_start_url.");
  const startedAt = Date.now();

  // 1) Crawlen (Seiten + verlinkte same-site PDFs).
  const { pages, pdfUrls, ...crawled } = await crawl(bot.crawl_start_url, {
    maxPages: bot.crawl_max_pages,
    publicOnly: opts?.publicOnly,
    concurrency: opts?.concurrency,
    textOnly: opts?.textOnly,
    maxDurationMs: opts?.maxDurationMs,
    signal: opts?.signal,
    onProgress: (p) =>
      onProgress?.({ ...p, phase: "crawling", chunks: 0 }),
  });

  // Schutz beim (Auto-)Recrawl: Lieferte der Crawl KEINE Seite (Website down,
  // blockiert, Timeout), NICHT den alten Index löschen — alten Stand behalten
  // und Fehler signalisieren (Anforderung: bei Fehlschlag nichts wegwerfen).
  if (pages.length === 0) {
    throw new Error("Keine Seiten gecrawlt (Website nicht erreichbar oder blockiert).");
  }

  // 2a) Pass 1: alle Seiten extrahieren (rechtliche Boilerplate ausklammern).
  const extracted: { url: string; title: string; text: string }[] = [];
  const extractUntil = Date.now() + (opts?.maxDurationMs ?? Infinity);
  let truncated = crawled.truncated;
  let unreadable = 0;
  for (const page of pages) {
    if (opts?.signal?.aborted) throw new Error("Crawl abgebrochen.");
    if (Date.now() > extractUntil) {
      truncated = true;
      break;
    }
    if (SKIP_INDEX_PATH.test(page.url)) continue;
    const content = await extractor.html(page.html);
    if (!content) {
      unreadable++;
      console.warn(`  ⚠️  ${page.url} übersprungen (nicht auswertbar).`);
    } else if (content.text) {
      extracted.push({ url: page.url, ...content });
    }
  }
  if (unreadable && !extracted.length) throw new Error("Keine Seite war auswertbar.");
  extractor.close(); // gibt den Speicher vor dem Einbetten frei, für PDFs startet er neu

  // 2b) Seitenübergreifendes Boilerplate ermitteln (Menü/Footer/Cookie-Zeilen, die
  //     auf vielen Seiten identisch vorkommen) und aus jedem Seitentext entfernen.
  const boilerplate = detectBoilerplateLines(extracted.map((e) => e.text));

  // 2c) Pass 2: bereinigen, chunking, embedden.
  // Adaptiver Cap: hängt von der Gesamtzahl indexierbarer Seiten ab (One-Pager
  // dürfen deutlich mehr, damit Preise/Details nicht abgeschnitten werden).
  const perPageCap = maxChunksPerPage(extracted.length);
  const knowledge: PageKnowledge[] = [];
  const stopAt = startedAt + (opts?.maxTotalMs ?? Infinity);
  let totalChunks = 0;
  for (const page of extracted) {
    if (opts?.signal?.aborted) throw new Error("Crawl abgebrochen.");
    if (knowledge.length >= MIN_PAGES && Date.now() > stopAt) {
      truncated = true;
      break;
    }
    const text = stripBoilerplate(page.text, boilerplate);
    if (text.length < 40) continue; // nach Bereinigung leer/trivial -> überspringen

    let chunks = chunkText(text);
    // Chunks pro Seite deckeln (adaptiv, s. maxChunksPerPage): verhindert bei vielen
    // Seiten, dass eine sehr lange Seite die Wissensbasis dominiert — lässt aber bei
    // One-Pagern genug Chunks, damit Inhalte wie Preistabellen erhalten bleiben.
    if (chunks.length > perPageCap) {
      chunks = chunks.slice(0, perPageCap);
    }

    knowledge.push(await pageKnowledge(page.url, page.title || null, text, chunks));
    totalChunks += chunks.length;

    onProgress?.({
      phase: "indexing",
      fetched: pages.length,
      queued: 0,
      currentUrl: page.url,
      chunks: totalChunks,
    });
  }

  // 2d) Verlinkte PDFs (z. B. Preislisten) mit auslesen und wie Seitentext indexieren
  //     (Prompt 16 #2). Quelle = PDF-URL, damit der Bot direkt aufs PDF verlinken kann.
  //     Optional gedeckelt (Demo-Crawl): nur die ersten maxPdfs bearbeiten.
  const pdfList =
    opts?.maxPdfs != null ? [...pdfUrls].slice(0, Math.max(0, opts.maxPdfs)) : [...pdfUrls];
  for (const pdfUrl of pdfList) {
    if (opts?.signal?.aborted) throw new Error("Crawl abgebrochen.");
    if (SKIP_INDEX_PATH.test(pdfUrl)) continue; // rechtliche PDFs (AGB/Datenschutz) auslassen
    // Fehler pro PDF -> überspringen, Crawl NICHT abbrechen.
    const pdf = await fetchPdf(pdfUrl, opts?.publicOnly).catch(() => null);
    const pdfText = pdf && (await extractor.pdf(pdf));
    if (!pdfText || pdfText.length < 40) continue; // unlesbar/gescannt/leer

    let chunks = chunkText(pdfText);
    // PDFs (oft Preislisten = Kern-Content) großzügiger deckeln, damit die
    // strukturierten Tabellen-Datensätze nicht abgeschnitten werden.
    const pdfCap = Math.max(perPageCap, 50);
    if (chunks.length > pdfCap) chunks = chunks.slice(0, pdfCap);

    knowledge.push(await pageKnowledge(pdfUrl, pdfTitleFromUrl(pdfUrl), pdfText, chunks));
    totalChunks += chunks.length;
    onProgress?.({
      phase: "indexing",
      fetched: pages.length,
      queued: 0,
      currentUrl: pdfUrl,
      chunks: totalChunks,
    });
  }

  // 3) Bestehende Wissensbasis in einem Zug ersetzen.
  replaceBotKnowledge(bot.id, knowledge);
  setLastCrawledAt(bot.id, Date.now());
  onProgress?.({
    phase: "done",
    fetched: pages.length,
    queued: 0,
    currentUrl: "",
    chunks: totalChunks,
  });

  return { pages: knowledge.length, chunks: totalChunks, truncated };
}

/** Textstücke einer Seite einbetten und für das Speichern zusammenstellen. */
async function pageKnowledge(
  url: string,
  title: string | null,
  text: string,
  chunks: string[],
): Promise<PageKnowledge> {
  const embeddings = await embedForIndex(chunks);
  return {
    url,
    title,
    contentHash: sha256(text),
    chunks: chunks.map((content, i) => ({
      content,
      embedding: embeddings[i],
      tokenCount: estimateTokens(content),
    })),
  };
}

/**
 * Ermittelt "Boilerplate"-Zeilen: Textzeilen, die auf vielen Seiten identisch
 * vorkommen (Navigationsmenü, Footer, Cookie-Hinweis, Copyright etc.). Solche
 * Zeilen tragen keinen seitenspezifischen Inhalt, machen aber alle Seiten
 * ähnlich und verschlechtern die Suche — daher werden sie entfernt.
 *
 * Schwelle: eine Zeile gilt als Boilerplate, wenn sie auf >= 40 % der Seiten
 * (mindestens aber 3 Seiten) vorkommt.
 */
function detectBoilerplateLines(texts: string[]): Set<string> {
  const n = texts.length;
  const boiler = new Set<string>();
  if (n < 3) return boiler; // zu wenige Seiten für eine sinnvolle Erkennung
  const threshold = Math.max(3, Math.ceil(n * 0.4));
  const counts = new Map<string, number>();
  for (const t of texts) {
    const seenOnPage = new Set<string>();
    for (const raw of t.split("\n")) {
      const line = raw.trim();
      if (line.length < 3) continue;
      if (seenOnPage.has(line)) continue; // pro Seite nur einmal zählen
      seenOnPage.add(line);
      counts.set(line, (counts.get(line) ?? 0) + 1);
    }
  }
  for (const [line, c] of counts) if (c >= threshold) boiler.add(line);
  return boiler;
}

function stripBoilerplate(text: string, boiler: Set<string>): string {
  if (boiler.size === 0) return text.trim();
  return text
    .split("\n")
    .filter((l) => !boiler.has(l.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
