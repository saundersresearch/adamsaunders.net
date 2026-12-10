// One-off: convert jekyll-webmention_io's _data/webmentions/outgoing.yml into this
// site's src/_data/outgoing.json (see scripts/send-webmentions.mjs for the format).
//
//   node scripts/migrate-jekyll-webmention-data.mjs /path/to/old/_data/webmentions/outgoing.yml
import fs from "node:fs";
import { load } from "js-yaml";

const [, , input = "outgoing.yml"] = process.argv;
const old = load(fs.readFileSync(input, "utf8")) ?? {};
const site = load(fs.readFileSync("src/_data/site.yml", "utf8"));
const mapped = new Map(
  Object.values(site.webmentions.syndication)
    .filter((t) => t.response_mapping)
    .map((t) => [t.endpoint, t.response_mapping]),
);

const out = {};
for (const [source, targets] of Object.entries(old)) {
  out[source] = Object.entries(targets).map(([target, value]) => {
    const entry = { target };
    if (value && typeof value === "object") {
      // a syndication endpoint's JSON response: keep only what the templates map out of it
      entry.status = 201;
      if (mapped.has(target) && typeof value.url === "string") entry.syndication = value.url;
    } else {
      // jekyll-webmention_io recorded a counter or `false`; remember only that the target was handled
      entry.status = null;
      entry.migrated = true;
    }
    return entry;
  });
}
fs.writeFileSync("src/_data/outgoing.json", JSON.stringify(out, null, 2) + "\n");
console.log(`migrated ${Object.keys(out).length} sources`);
