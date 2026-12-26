/** Wertet fremdes HTML und PDF in einem eigenen Thread aus. Aufruf nur über isolated-extractor.ts. */
import { parentPort } from "node:worker_threads";
import { extractContent } from "./extract.js";
import { extractPdfText } from "./pdf-text.js";
import type { ExtractJob } from "./isolated-extractor.js";

parentPort!.on("message", async (job: ExtractJob) => {
  let result: unknown = null; // null = nicht auswertbar (z. B. defekt oder passwortgeschützt)
  try {
    result = "html" in job ? extractContent(job.html) : await extractPdfText(job.pdf);
  } catch {
    /* bleibt null, die Seite wird übersprungen */
  }
  parentPort!.postMessage(result);
});
