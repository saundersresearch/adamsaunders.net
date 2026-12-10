#!/usr/bin/env node
// Sends outgoing webmentions for the posts and notes on the *deployed* site and records
// the results as data for the templates. Replaces `jekyll webmention` (jekyll-webmention_io).
//
//   node scripts/send-webmentions.mjs [--dry-run] [--only <page url>] [--site-dir _site]
//
// 1. Syndication (POSSE) targets, e.g. Bridgy Publish. A page links to a target listed in
//    src/_data/site.yml (`webmentions.syndication`) via `syndicate_to:`. Each (page, target)
//    pair is sent once; the target's JSON response is run through the target's
//    `response_mapping` (e.g. `syndication: $.url`) and stored in src/_data/outgoing.json,
//    where the layouts read it to show "Syndicated to ...".
// 2. Every other link on the page: discovered and sent with the published @remy/webmention
//    library (https://github.com/remy/webmention.app). Each (page, target) pair is sent once.
//
// outgoing.json format: { "<page url>": [ { target, status, sent, syndication?, error?, attempts? } ] }
import fs from "node:fs";
import path from "node:path";
import { load as loadYaml } from "js-yaml";
import Webmention from "@remy/webmention";
import discoverEndpoint from "@remy/webmention/shared/lib/endpoint.js";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);

const DRY_RUN = flag("dry-run");
const SITE_DIR = option("site-dir", "_site");
const ONLY = option("only");
const LEDGER = "src/_data/outgoing.json";
const MAX_ATTEMPTS = 3; // give up on a (page, target) pair after this many failures
const RESCAN_DAYS = 30; // pages newer than this are re-scanned for new links on every run

const site = loadYaml(fs.readFileSync("src/_data/site.yml", "utf8"));
const BASE = site.url;
const syndicationTargets = Object.values(site.webmentions.syndication);
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : {};
const save = () => !DRY_RUN && fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + "\n");

// ---- pages: every post and note in the sitemap, with its built HTML
const sitemap = fs.readFileSync(path.join(SITE_DIR, "sitemap.xml"), "utf8");
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)]
  .map(([, url, lastmod]) => ({ url, lastmod: lastmod ? new Date(lastmod) : null }))
  .filter(({ url }) => /^https?:\/\/[^/]+\/(posts|notes)\//.test(url))
  .filter(({ url }) => !ONLY || url === ONLY);

const entryFor = (source, target) => (ledger[source] ??= []).find((e) => e.target === target);
const alreadyDone = (e) => e && ((e.status >= 200 && e.status < 400) || e.migrated || e.attempts >= MAX_ATTEMPTS);

// `$.a.b` -> value (the only JSONPath form used in site.yml)
const jsonPath = (obj, expr) => expr.replace(/^\$\.?/, "").split(".").filter(Boolean).reduce((o, k) => o?.[k], obj);

// ---- 1. syndication targets
async function syndicate(page, html) {
  const links = new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
  for (const target of syndicationTargets.filter((t) => links.has(t.endpoint))) {
    const existing = entryFor(page.url, target.endpoint);
    if (alreadyDone(existing)) continue;
    console.log(`${DRY_RUN ? "[dry run] would send" : "sending"} ${page.url} -> ${target.endpoint}`);
    if (DRY_RUN) continue;

    const entry = existing ?? { target: target.endpoint };
    if (!existing) ledger[page.url].push(entry);
    try {
      const { endpoint } = await discoverEndpoint(target.endpoint);
      if (!endpoint) throw new Error("no webmention endpoint found");
      const res = await fetch(endpoint.url, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ source: page.url, target: target.endpoint }),
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      Object.assign(entry, { status: res.status, sent: new Date().toISOString() });
      if (res.status < 400) {
        for (const [key, expr] of Object.entries(target.response_mapping ?? {})) {
          const value = json && jsonPath(json, expr);
          if (value) entry[key] = value;
        }
        delete entry.error; delete entry.attempts;
      } else {
        entry.error = text.slice(0, 500);
        entry.attempts = (entry.attempts ?? 0) + 1;
      }
    } catch (e) {
      Object.assign(entry, { status: 0, error: String(e.message ?? e), attempts: (entry.attempts ?? 0) + 1, sent: new Date().toISOString() });
    }
    console.log(`  -> ${entry.status}${entry.syndication ? ` ${entry.syndication}` : ""}${entry.error ? ` (${entry.error.slice(0, 120)})` : ""}`);
    save();
  }
}

// ---- 2. all other links on the page (published tool: @remy/webmention)
const handledElsewhere = (target) => syndicationTargets.some((t) => target.startsWith(t.endpoint));
function discoverLinks(url) {
  return new Promise((resolve) => {
    const wm = new Webmention({ limit: 200, send: false });
    wm.on("error", (e) => { console.warn(`  ! ${url}: ${e.message ?? e}`); });
    wm.on("endpoints", (found) => resolve({ wm, found }));
    wm.on("end", () => resolve({ wm, found: wm.endpoints ?? [] }));
    wm.fetch(url);
    setTimeout(() => resolve({ wm, found: [] }), 120_000);
  });
}
async function sendLinks(page, isNew) {
  const recent = page.lastmod && Date.now() - page.lastmod < RESCAN_DAYS * 864e5;
  if (!isNew && !recent) return;
  const { wm, found } = await discoverLinks(page.url);
  const todo = found.filter((f) => !handledElsewhere(f.target) && !alreadyDone(entryFor(page.url, f.target)));
  if (!todo.length) return;
  for (const f of todo) console.log(`${DRY_RUN ? "[dry run] would send" : "sending"} ${page.url} -> ${f.target}`);
  if (DRY_RUN) return;
  await new Promise((resolve) => {
    wm.on("sent", (r) => {
      const entry = entryFor(page.url, r.target) ?? (ledger[page.url].push({ target: r.target }), entryFor(page.url, r.target));
      Object.assign(entry, { status: r.status, sent: new Date().toISOString() });
      if (r.status >= 400) { entry.error = String(r.error ?? "").slice(0, 500); entry.attempts = (entry.attempts ?? 0) + 1; }
      console.log(`  -> ${r.status} ${r.target}`);
    });
    wm.on("end", resolve);
    wm.endpoints = todo;
    wm.sendWebMentions();
  });
  // a target that matched the endpoint's own URL rather than the link is still "the link we sent"
  save();
}

for (const page of pages) {
  const file = path.join(SITE_DIR, new URL(page.url).pathname, "index.html");
  if (!fs.existsSync(file)) continue;
  const isNew = !(page.url in ledger);
  ledger[page.url] ??= [];
  await syndicate(page, fs.readFileSync(file, "utf8"));
  await sendLinks(page, isNew);
}
if (!DRY_RUN) {
  // drop pages that have no entries at all, keep the file stable
  for (const [k, v] of Object.entries(ledger)) if (!v.length) delete ledger[k];
}
save();
console.log(DRY_RUN ? "dry run complete" : `done; results saved to ${LEDGER}`);
