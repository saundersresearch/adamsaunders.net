#!/usr/bin/env node
// Tells the WebSub hub (Superfeedr, `websub_hub` in src/_data/site.yml) that the site's feeds
// have changed, so it fetches them and notifies subscribers. Run after the site is deployed.
//
//   node scripts/ping-hub.mjs [--dry-run]
import fs from "node:fs";
import { load as loadYaml } from "js-yaml";

const DRY_RUN = process.argv.includes("--dry-run");
const site = loadYaml(fs.readFileSync("src/_data/site.yml", "utf8"));
const FEEDS = ["/feed.xml", "/feed/notes.xml"].map((p) => site.url + p);

if (!site.websub_hub) {
  console.log("No websub_hub configured; nothing to do.");
  process.exit(0);
}

let failed = false;
for (const feed of FEEDS) {
  if (DRY_RUN) {
    console.log(`[dry run] would publish ${feed} to ${site.websub_hub}`);
    continue;
  }
  try {
    const res = await fetch(site.websub_hub, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ "hub.mode": "publish", "hub.url": feed }),
    });
    console.log(`${feed}: ${res.status} ${(await res.text()).trim().slice(0, 200)}`);
    if (!res.ok) failed = true;
  } catch (err) {
    console.error(`${feed}: ${err.message}`);
    failed = true;
  }
}
// A failed ping shouldn't fail the deploy; the next run will ping again
if (failed) console.warn("Some pings failed (see above).");
