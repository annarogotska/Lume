/* Tell IndexNow search engines (Bing, Yandex and others — not Google) about every URL in the sitemap.
   Runs after deploy. The key is public by design: it only proves we control the domain. */
import { readFileSync } from "node:fs";

const KEY = "c8bcf4cddcc06fd493a133dc3af67ff8";
const HOST = "nuvel.studio";
const xml = readFileSync(new URL("../dist/sitemap.xml", import.meta.url), "utf8");
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`indexnow: ${urlList.length} URLs → HTTP ${res.status}`);
if (!res.ok) process.exit(1);
