#!/usr/bin/env node
// Looks up the standard.site URI of each post sent to Bridgy Fed, and caches it.
import fs from "node:fs";

const CACHE = "src/_data/standardSite.json";
const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {});
const outgoing = read("src/_data/outgoing.json");
const cache = read(CACHE);

const bridged = (e) =>
  (e.target.startsWith("https://fed.brid.gy") || e.target.startsWith("https://brid.gy")) &&
  (e.migrated || (e.status >= 200 && e.status < 400));

for (const [url, entries] of Object.entries(outgoing)) {
  if (cache[url] || !new URL(url).pathname.startsWith("/posts/")) continue;
  if (!entries.some(bridged)) continue;
  try {
    const res = await fetch(`https://web.brid.gy/convert/bsky/${url}`, {
      signal: AbortSignal.timeout(10_000),
    });
    const uri = res.headers.get("link")
      ?.match(/at:\/\/[^>\s]+\/site\.standard\.document\/[^>\s;,]+/)?.[0];
    if (uri) cache[url] = uri;
    console.log(`${url} -> ${uri ?? `not found (${res.status})`}`);
  } catch (e) {
    console.warn(`${url}: ${e.message}`);
  }
}

fs.writeFileSync(CACHE, JSON.stringify(cache, null, 2) + "\n");