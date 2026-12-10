import { load as loadYaml } from "js-yaml";
import { DateTime } from "luxon";
import { md } from "./lib/markdown.js";

const TIMEZONE = "America/Chicago";

const SITE_URL = "https://adamsaunders.net";

export default async function (eleventyConfig) {
  /* ---------- Webmentions ---------- */
  // Incoming webmentions are rendered in the browser by webmention.io's widget
  // (src/_includes/webmentions.html). Outgoing ones are sent by scripts/send-webmentions.mjs,
  // which records Bridgy responses in _data/outgoing.json. Like jekyll-webmention_io,
  // expose those syndication URLs to the page as `syndication`.
  eleventyConfig.addGlobalData("eleventyComputed", {
    syndication: (data) => {
      if (!data.page?.url) return undefined;
      const urls = (data.outgoing?.[SITE_URL + data.page.url] ?? []).flatMap((e) => e.syndication ?? []);
      return urls.length ? [...new Set(urls)] : undefined;
    },
  });

  /* ---------- Data ---------- */
  // _data/*.yml (site.yml, navigation.yml, ui-text.yml, webmentions/*.yml)
  eleventyConfig.addDataExtension("yml,yaml", (contents) => loadYaml(contents));

  /* ---------- Dates ---------- */
  // Jekyll reads dates in the site timezone and accepts forms such as
  // `2025-11-07 15:48:00 -0500`, `2024-01-02 9:30 CST` and bare `2025-01-01`;
  // Eleventy would read the latter two as UTC / fail. A date taken from a file
  // name (YYYY-MM-DD-...) is likewise midnight site time in Jekyll.
  const ZONE_ABBR = { CST: -6, CDT: -5, EST: -5, EDT: -4, MST: -7, MDT: -6, PST: -8, PDT: -7, UTC: 0, GMT: 0 };
  eleventyConfig.addDateParsing(function (dateValue) {
    if (!dateValue) {
      const m = this.page.inputPath.match(/(\d{4}-\d{2}-\d{2})/);
      return m ? DateTime.fromISO(m[1], { zone: TIMEZONE }).toJSDate() : undefined;
    }
    if (dateValue instanceof Date) {
      // YAML parses a bare date as midnight UTC
      if (dateValue.getTime() % 86400000 === 0) {
        const { year, month, day } = DateTime.fromJSDate(dateValue, { zone: "utc" });
        return DateTime.fromObject({ year, month, day }, { zone: TIMEZONE }).toJSDate();
      }
      return undefined;
    }
    if (typeof dateValue === "string") {
      const m = dateValue.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([A-Z]{3,4}|Z|[+-]\d{2}:?\d{2})?$/);
      if (!m) return undefined;
      const [, ymd, h, mi, sec = "00", tz] = m;
      const iso = `${ymd}T${h.padStart(2, "0")}:${mi}:${sec}`;
      let zone = TIMEZONE;
      if (tz === "Z") zone = "utc";
      else if (tz in ZONE_ABBR) zone = `UTC${ZONE_ABBR[tz] < 0 ? "-" : "+"}${Math.abs(ZONE_ABBR[tz])}`;
      else if (tz) zone = `UTC${tz.slice(0, 3)}:${tz.replace(":", "").slice(3)}`;
      return DateTime.fromISO(iso, { zone }).toJSDate();
    }
    return undefined;
  });

  /* ---------- Markdown (kramdown -> markdown-it) ---------- */
  eleventyConfig.setLibrary("md", md);

  /* ---------- Liquid ---------- */
  eleventyConfig.setLiquidOptions({
    jekyllInclude: true, // {% include foo.html key=val %} and `include.key`
    jekyllWhere: true,
    extname: ".html",
    dynamicPartials: false,
    timezoneOffset: TIMEZONE, // `date` filter renders in the site timezone
  });
  // Jekyll filters with no LiquidJS / Eleventy equivalent
  eleventyConfig.addFilter("markdownify", (s) => (s == null ? "" : md.render(String(s))));
  // Ruby's url_encode (CGI.escape) escapes ! ' ( ) ~ and writes spaces as +; LiquidJS leaves the former alone
  eleventyConfig.addFilter("url_encode", (s) =>
    encodeURIComponent(String(s ?? "")).replace(/[!'()~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, "+"),
  );
  eleventyConfig.addFilter("absoluteUrl", (url, base) => (url == null ? url : new URL(url, base).toString()));

  // The site uses the `.markdown` extension for some pages
  eleventyConfig.addExtension("markdown", { key: "md" });

  /* ---------- Static files ---------- */
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/.well-known": ".well-known" });
  eleventyConfig.addPassthroughCopy({ "LICENSE.md": "LICENSE.md" });
  eleventyConfig.addPassthroughCopy({ "CNAME": "CNAME" });
  eleventyConfig.addPassthroughCopy({ "src/publickey.asc": "publickey.asc" });
  eleventyConfig.addPassthroughCopy({ "src/feed.xslt.xml": "feed.xslt.xml" });

  /* ---------- Collections (same shape as Jekyll's site.posts / site.notes) ---------- */
  // Drafts from IndieKit have `permalink: false` (no output page, `url` is false): keep them out of every collection
  const published = (api, glob) => api.getFilteredByGlob(glob).filter((item) => item.url !== false);
  const toDoc = (item) => ({
    ...item.data,
    url: item.url,
    date: item.date,
    id: item.url.replace(/\/$/, ""),
    path: item.inputPath,
    inputPath: item.inputPath, // lets the getPrevious/NextCollectionItem filters locate the page
    outputPath: item.outputPath,
    get content() {
      return item.templateContent;
    },
  });
  // Jekyll orders documents by date, then path; site.posts is newest first
  const byDate = (a, b) => a.date - b.date || a.inputPath.localeCompare(b.inputPath);
  const newestFirst = (items) => items.sort(byDate).reverse();
  eleventyConfig.addCollection("posts", (api) =>
    newestFirst(published(api, "src/_posts/*")).map(toDoc),
  );
  eleventyConfig.addCollection("notes", (api) =>
    newestFirst(published(api, "src/_notes/*")).map(toDoc),
  );

  // Jekyll's site.tags / site.categories: { name: [posts, newest first] }, built from posts only
  const taxonomy = (api, key, singular) => {
    const index = {};
    const posts = published(api, "src/_posts/*").sort((a, b) => a.date - b.date);
    for (const item of posts) {
      const raw = item.data[key] ?? item.data[singular] ?? [];
      const names = typeof raw === "string" ? raw.split(/\s+/) : raw;
      for (const name of names) (index[name] ??= []).push(toDoc(item));
    }
    for (const list of Object.values(index)) list.reverse();
    return index;
  };
  eleventyConfig.addCollection("tagIndex", (api) => taxonomy(api, "tags", "tag"));
  eleventyConfig.addCollection("categoryIndex", (api) => taxonomy(api, "categories", "category"));

  // Page lists used by sitemap.xml and the redirect pages (what jekyll-sitemap / jekyll-redirect-from did)
  eleventyConfig.addCollection("htmlPages", (api) =>
    published(api, "src/_pages/*").sort((a, b) => a.inputPath.localeCompare(b.inputPath)).map(toDoc),
  );
  // `redirect_from` entries -> { from, to }, in the order Jekyll generated them (posts, notes, pages)
  eleventyConfig.addCollection("redirects", (api) =>
    [
      ...published(api, "src/_posts/*").sort(byDate),
      ...published(api, "src/_notes/*").sort(byDate),
      ...published(api, "src/_pages/*").sort((a, b) => a.inputPath.localeCompare(b.inputPath)),
    ].flatMap((item) => [].concat(item.data.redirect_from ?? []).map((from) => ({ from, to: SITE_URL + item.url }))),
  );

  return {
    dir: { input: "src", output: "_site", includes: "_includes", layouts: "_layouts", data: "_data" },
    markdownTemplateEngine: "liquid",
    htmlTemplateEngine: "liquid",
    templateFormats: ["md", "markdown", "html", "liquid"],
  };
}
