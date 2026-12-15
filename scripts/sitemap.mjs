/* Build dist/sitemap.xml from the pre-rendered pages, so it can never drift from the routes. */
import { readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://nuvel.studio";
const DIST = fileURLToPath(new URL("../dist", import.meta.url));
const SKIP = new Set(["404", "thank-you"]);

const pages = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name.endsWith(".html"))
  .map((f) => relative(DIST, join(f.parentPath ?? f.path, f.name)).split(sep).join("/").replace(/\.html$/, ""))
  .filter((p) => !SKIP.has(p))
  .map((p) => (p === "index" ? "" : p))
  .sort();

if (!pages.length) throw new Error("sitemap: no pre-rendered pages found in dist/");

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.map((p) => `  <url><loc>${BASE}/${p}</loc></url>`),
  "</urlset>",
  "",
].join("\n");

writeFileSync(join(DIST, "sitemap.xml"), xml);
console.log(`sitemap: ${pages.length} URLs`);
