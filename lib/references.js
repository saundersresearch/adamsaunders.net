// Fills `references` (read by src/_includes/response.html) for replies, likes, reposts,
// bookmarks and quotes by fetching the target and parsing its microformats. References
// already in front matter (written by IndieKit) win and are never fetched.
import Fetch from "@11ty/eleventy-fetch";
import { mf2 } from "microformats-parser";
import { mf2tojf2 } from "@paulrobertlloyd/mf2tojf2";

const PROPS = ["in-reply-to", "bookmark-of", "repost-of", "like-of", "quotation-of"];

// On pages with several top-level microformats, pick the h-entry for `url`
// and resolve a bare author URL to an h-card on the same page.
function pickEntry(jf2, url) {
  if (!jf2.children) return jf2; // single-item page: unchanged
  const items = jf2.children;
  const entries = items.filter((i) => i.type === "entry" || i.type === "cite");
  const entry = entries.find((e) => [e.url].flat().includes(url)) ?? entries[0] ?? items[0];
  if (typeof entry.author === "string") {
    const card = items.find((i) => i.type === "card" && [i.url].flat().includes(entry.author));
    if (card) entry.author = card;
  }
  return entry;
}

export const references = async (data) => {
  const refs = { ...(data.references ?? {}) }; // hand-written entries win
  // IndieKit stores pages with several microformats as `children: [card, entry]`: flatten to the entry
  for (const [url, ref] of Object.entries(refs)) {
    if (ref?.children) refs[url] = { url, ...pickEntry(ref, url) };
  }
  for (const url of PROPS.flatMap((p) => [data[p] ?? []].flat())) {
    if (refs[url]) continue;
    try {
      const html = await Fetch(url, { duration: "*", type: "text" });
      const parsed = mf2(html, { baseUrl: url, experimental: { metaformats: true } });
      refs[url] = { url, ...pickEntry(mf2tojf2(parsed), url) };
    } catch (e) {
      console.warn(`references: skip ${url}: ${e.message}`);
    }
  }
  return refs;
};
