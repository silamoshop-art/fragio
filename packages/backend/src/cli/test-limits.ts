/**
 * CLI-Test für die Grenzen beim Einlesen fremder Websites:
 *   npm --workspace @sitebot/backend run test:limits
 *
 * Startet eine kleine lokale Website mit ungewöhnlichen Seiten und prüft, dass der Server
 * dabei erreichbar bleibt, nichts hängen bleibt und keine riesigen Textstücke entstehen.
 * Danach fällt der Browser beim Lesen aus.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { chromium, type Browser } from "playwright";
import { getDb, closeDb } from "../db/index.js";
import { createBot, createTenant, countChunks, deleteBot, getBot, updateBot } from "../db/repo.js";
import { crawlAndIndex } from "../crawler/index.js";
import { embed } from "../llm/embedder.js";
import { newApiKey, randomId, sha256 } from "../util/id.js";

const EMAIL = "limitstest@sitebot.local";
const MAX_PAUSE_MS = 2_000; // so lange darf der Server höchstens am Stück nicht antworten

let pass = 0,
  fail = 0;
const check = (l: string, c: boolean) => {
  console.log(`  ${c ? "✅" : "❌"} ${l}`);
  c ? pass++ : fail++;
};

// Je Seite ein eigener Satz: Gleiche Zeilen auf mehreren Seiten gelten als Menü oder Fußzeile.
const p = (topic: string) => `<p>Hier steht ein ganz normaler Satz über das Thema ${topic}.</p>`;
const page = (title: string, body: string) =>
  `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
const links = (...paths: string[]) => paths.map((x) => `<a href="${x}">${x}</a>`).join(" ");

const PAGES: Record<string, string> = {
  "/": page("Start", `<main><h1>Start</h1>${p("Fahrschule").repeat(10)}${links("/a", "/b", "/c", "/schleife")}</main>`),
  "/a": page("Seite A", `<main><h1>Anfahrt</h1>${p("Anfahrt").repeat(10)}</main>`),
  "/b": page("Seite B", `<main><h1>Buchhaltung</h1>${p("Buchhaltung").repeat(10)}</main>`),
  "/c": page("T".repeat(5_000), `<main><h1>Liste</h1><p>${"Eintrag ohne Satzzeichen ".repeat(4_000)}</p></main>`),
  "/schleife": page("Schleife", `<main>${p("Schleife").repeat(10)}</main><script>setTimeout(()=>{for(;;){}},300)</script>`),
  "/breit": page("Breit", `<main><h1>Breit</h1>${p("Breite").repeat(80_000)}</main>`),
};

/** Führt work aus und misst die längste Zeit, in der der Prozess auf nichts reagiert hat. */
async function longestPause(work: () => Promise<unknown>): Promise<number> {
  let last = performance.now();
  let longest = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
  }, 10);
  try {
    await work();
    await new Promise((r) => setTimeout(r, 30));
  } finally {
    clearInterval(timer);
  }
  return Math.round(longest);
}

/** Führt work aus und ruft vor jeder neuen Browserseite onPage auf, um einen Ausfall nachzustellen. */
async function withFailingBrowser<T>(
  onPage: (browser: Browser, count: number) => unknown,
  work: () => Promise<T>,
): Promise<T> {
  const launch = chromium.launch;
  chromium.launch = async (options) => {
    const browser = await launch.call(chromium, options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (contextOptions) => {
      const context = await newContext(contextOptions);
      const newPage = context.newPage.bind(context);
      let count = 0;
      context.newPage = async () => {
        await onPage(browser, ++count);
        return newPage();
      };
      return context;
    };
    return browser;
  };
  try {
    return await work();
  } finally {
    chromium.launch = launch;
  }
}

async function main() {
  console.log("── Test der Grenzen beim Einlesen ──\n");
  const server = http.createServer((req, res) => {
    const html = PAGES[req.url ?? ""];
    res.writeHead(html ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
    res.end(html ?? "nicht gefunden");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const db = getDb();
  db.prepare("DELETE FROM tenants WHERE email=?").run(EMAIL);
  const tenantId = randomId();
  createTenant(tenantId, EMAIL, sha256(newApiKey()));
  const bot = createBot({ tenantId, name: "Limits-Bot", startUrl: `${base}/`, maxPages: 10 });
  await embed(["Modell laden"]); // das Laden selbst soll nicht mitgemessen werden

  console.log("1) Website mit einer Seite, deren Skript nie endet:");
  const start = Date.now();
  const result = await crawlAndIndex(getBot(bot.id)!);
  check(`Einlesen endet (${Math.round((Date.now() - start) / 1000)} s)`, Date.now() - start < 60_000);
  check(`Alle übrigen Seiten gelesen (${result.pages} von 4)`, result.pages === 4);
  const rows = db
    .prepare("SELECT page_title AS title, LENGTH(content) AS chars FROM chunks WHERE bot_id=?")
    .all(bot.id) as { title: string; chars: bigint }[];
  const longest = Math.max(...rows.map((r) => Number(r.chars)));
  check(`Kein riesiges Textstück (längstes ${longest} Zeichen)`, longest <= 4_000);
  check("Überlanger Seitentitel gekürzt", rows.every((r) => r.title.length <= 300));

  console.log("\n2) Sehr große Seite (rund 5 MB):");
  const before = countChunks(bot.id);
  updateBot(bot.id, { crawl_start_url: `${base}/breit` });
  const pause = await longestPause(() => crawlAndIndex(getBot(bot.id)!).catch(() => {}));
  check(`Server bleibt erreichbar (längste Pause ${pause} ms)`, pause < MAX_PAUSE_MS);
  check(`Wissensbasis nicht leer (${countChunks(bot.id)} Textstücke, vorher ${before})`, countChunks(bot.id) > 0);

  console.log("\n3) Browser fällt beim Lesen aus:");
  updateBot(bot.id, { crawl_start_url: `${base}/` });
  const visitor = new AbortController();
  const ended = await withFailingBrowser(
    () => new Promise(() => {}), // antwortet nie
    () =>
      Promise.race([
        crawlAndIndex(getBot(bot.id)!, () => setTimeout(() => visitor.abort(), 100), {
          signal: visitor.signal,
        }).then(() => false, () => true),
        new Promise<boolean>((r) => setTimeout(() => r(false), 5_000)),
      ]),
  );
  check("Abbruch wirkt sofort, auch wenn der Browser nicht mehr antwortet", ended);
  const complete = countChunks(bot.id);
  const crashed = await withFailingBrowser(
    (browser, count) => count === 3 && browser.close(),
    () => crawlAndIndex(getBot(bot.id)!).then(() => false, () => true),
  );
  check("Absturz mitten im Lesen wird als Fehler gemeldet", crashed);
  check(`Vorhandene Wissensbasis bleibt (${countChunks(bot.id)} von ${complete} Textstücken)`, countChunks(bot.id) === complete);

  deleteBot(bot.id);
  db.prepare("DELETE FROM tenants WHERE email=?").run(EMAIL);
  server.close();
  console.log(`\n${fail === 0 ? "✅ Alle" : "⚠️  " + pass + "/" + (pass + fail)} Checks bestanden.`);
  closeDb();
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("❌ Test fehlgeschlagen:", err.message);
  closeDb();
  process.exit(1);
});
