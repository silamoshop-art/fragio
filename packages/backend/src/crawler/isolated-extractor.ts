/**
 * Fremdes HTML und PDF in einem eigenen Thread auswerten, mit Zeit- und Speichergrenze.
 *
 * Im Haupt-Thread hielte eine sehr große Seite den ganzen Server an. Hier läuft er weiter,
 * und nach Ablauf der Zeit wird nur die eine Seite übersprungen.
 */
import { Worker } from "node:worker_threads";
import type { ExtractedPage } from "./extract.js";

const HTML_LIMIT_MS = 10_000;
const PDF_LIMIT_MS = 30_000;
const HEAP_LIMIT_MB = 512;

// Unter tsx liegt die Datei als .ts vor, im Build als .js.
const WORKER_URL = new URL(
  import.meta.url.endsWith(".ts") ? "./extract-worker.ts" : "./extract-worker.js",
  import.meta.url,
);

export type ExtractJob = { html: string } | { pdf: Uint8Array };

export class IsolatedExtractor {
  private worker: Worker | null = null;

  /** Titel und Text einer Seite, null = nicht auswertbar (defekt, zu groß oder zu langsam). */
  html(html: string): Promise<ExtractedPage | null> {
    return this.run({ html }, HTML_LIMIT_MS);
  }

  /** Text eines PDFs, null = nicht auswertbar. */
  pdf(pdf: Uint8Array): Promise<string | null> {
    return this.run({ pdf }, PDF_LIMIT_MS);
  }

  /** Thread beenden. Beim nächsten Auftrag startet bei Bedarf ein neuer. */
  close(): void {
    void this.worker?.terminate();
    this.worker = null;
  }

  /** Immer nur ein Auftrag gleichzeitig: Aufrufer warten das Ergebnis ab. */
  private run<T>(job: ExtractJob, limitMs: number): Promise<T | null> {
    const worker = (this.worker ??= new Worker(WORKER_URL, {
      resourceLimits: { maxOldGenerationSizeMb: HEAP_LIMIT_MB },
    }));
    return new Promise((resolve) => {
      // Nur die eigenen Empfänger entfernen: removeAllListeners() träfe auch die internen von
      // Node, und der Thread bekäme danach keine Antwort mehr zugestellt.
      const settle = (result: T | null) => {
        clearTimeout(timer);
        worker.off("message", settle).off("error", fail).off("exit", fail);
        resolve(result);
      };
      const fail = () => {
        settle(null);
        worker.on("error", () => {}); // ein später Fehler darf den Server nicht beenden
        this.close();
      };
      const timer = setTimeout(fail, limitMs);
      worker.on("message", settle).on("error", fail).on("exit", fail);
      worker.postMessage(job);
    });
  }
}
