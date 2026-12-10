#!/usr/bin/env node
// Compares two built sites (e.g. the old Jekyll `_site` against this one) file by file.
// HTML and XML are compared after normalizing whitespace and void-tag slashes
// (kramdown wrote <img ... />, markdown-it writes <img ...>); everything else byte for byte.
//
//   node scripts/compare-sites.mjs <jekyll _site> <eleventy _site> [--details 10]
import fs from "node:fs";
import path from "node:path";

const [, , dirA, dirB, ...rest] = process.argv;
if (!dirA || !dirB) {
  console.error("usage: compare-sites.mjs <site A> <site B> [--details N]");
  process.exit(2);
}
const details = rest.includes("--details") ? Number(rest[rest.indexOf("--details") + 1]) : 5;

const walk = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))],
  );
const normalize = (s) =>
  s
    .replace(/\r/g, "")
    .replace(/<updated>[^<]*<\/updated><id>([^<]*feed[^<]*)</g, "<updated>*</updated><id>$1<") // build time
    .replace(/\s*\/>/g, ">")
    .replace(/>\s+</g, "><")
    .replace(/\s+/g, " ")
    .trim();

const a = new Set(walk(dirA));
const b = new Set(walk(dirB));
const missing = [...a].filter((f) => !b.has(f));
const extra = [...b].filter((f) => !a.has(f));
let identical = 0;
const different = [];
for (const f of a) {
  if (!b.has(f)) continue;
  const bufA = fs.readFileSync(path.join(dirA, f));
  const bufB = fs.readFileSync(path.join(dirB, f));
  const text = /\.(html|xml|txt|json)$/.test(f);
  const same = text ? normalize(bufA.toString()) === normalize(bufB.toString()) : bufA.equals(bufB);
  if (same) identical++;
  else if (text) {
    const x = normalize(bufA.toString()), y = normalize(bufB.toString());
    let i = 0;
    while (x[i] === y[i]) i++;
    different.push({ f, x: x.slice(Math.max(0, i - 60), i + 120), y: y.slice(Math.max(0, i - 60), i + 120) });
  } else different.push({ f });
}
console.log(`identical: ${identical}   different: ${different.length}   only in A: ${missing.length}   only in B: ${extra.length}`);
if (missing.length) console.log("only in A:", missing.join(", "));
if (extra.length) console.log("only in B:", extra.join(", "));
for (const d of different.slice(0, details)) console.log(`\n${d.f}${d.x ? `\n  A: ${d.x}\n  B: ${d.y}` : " (binary differs)"}`);
