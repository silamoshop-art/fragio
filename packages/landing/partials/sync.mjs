/**
 * Schreibt Kopf- und Fußzeile (header.html / footer.html) in alle Seiten unter public/.
 * Die Website hat bewusst keinen Build: Nach einer Änderung an den beiden Dateien
 * einmal ausführen und das Ergebnis mit committen.
 *
 *   node packages/landing/partials/sync.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, "..", "public");
const parts = { header: "", footer: "" };
for (const name of Object.keys(parts)) {
  parts[name] = fs.readFileSync(path.join(here, `${name}.html`), "utf8").replace(/\r\n/g, "\n").trim();
}

for (const file of fs.readdirSync(publicDir).filter((f) => f.endsWith(".html"))) {
  const target = path.join(publicDir, file);
  const before = fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n");
  let html = before;
  for (const [name, content] of Object.entries(parts)) {
    const re = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
    if (!re.test(html)) throw new Error(`${file}: Markierung "${name}" fehlt`);
    html = html.replace(re, (_m, start, end) => `${start}\n${content}\n${end}`);
  }
  // Aktiven Menüpunkt kennzeichnen (nur echte Seiten, keine Sprungmarken).
  html = html.replaceAll(`<a href="/${file}"`, `<a href="/${file}" aria-current="page"`)
    .replace(/<main[\s\S]*?<\/main>/, (m) => m.replaceAll(' aria-current="page"', ""));
  if (html !== before) {
    fs.writeFileSync(target, html);
    console.log("aktualisiert:", file);
  }
}
