# Jekyll -> Eleventy migration notes

## Plugin / feature mapping

| Jekyll | Eleventy |
| --- | --- |
| `jekyll-webmention_io` (incoming) | webmention.io's browser widget, `src/_includes/webmentions.html` (as on the Jekyll site); head links in `src/_includes/head/custom.html` |
| `jekyll-webmention_io` (outgoing, syndication) | `scripts/send-webmentions.mjs` (uses `@remy/webmention`); results in `src/_data/outgoing.json`, exposed to pages as `syndication` |
| minimal-mistakes 4.28.1 (gem) | copied into `src/` (layouts, includes, Sass, `main.min.js`) |
| `jekyll-feed` | `src/_generated/feed.liquid`, `feed-notes.liquid`, `src/_includes/atom-feed.html` (jekyll-feed's template, with the generator tag changed to Eleventy) |
| `jekyll-sitemap` (+ robots.txt) | `src/_generated/sitemap.liquid`, `robots.liquid` |
| `jekyll-redirect-from` | `redirect_from` front matter -> `redirects` collection -> `redirect-pages.liquid`, `redirects-json.liquid` |
| `jekyll-include-cache` | plain `include` |
| theme search (`lunr-store.js`, `lunr-en.js`, `lunr-gr.js`) | `src/_generated/*.liquid` |
| `jekyll-paginate` | not needed: pagination was never active (no `index.html` template) |
| `jemoji`, `jekyll-gist`, `jekyll-remote-theme`, GitHub metadata | not used by the content, dropped |
| kramdown | `markdown-it` (+ attrs for `{: ...}`, anchor for heading ids, footnotes), `lib/markdown.js` |
| `_config.yml` | `src/_data/site.yml`, `eleventy.config.js`, `*.11tydata.js` |
| `defaults:` / `permalink:` | `src/_posts/_posts.11tydata.js`, `src/_notes/_notes.11tydata.js`, `src/_pages/_pages.11tydata.js` |
| Sass via jekyll-sass-converter | Dart Sass (`npm run css`), pinned to 1.69.7 (newer versions round some colors differently) |

## Changes to templates and content

Mechanical, to run on Eleventy/LiquidJS (everything else in your templates is untouched):

* `page.foo` -> `foo` (Eleventy exposes front matter as top-level variables); `page.url`/`page.date` kept.
  Where Jekyll tested `page.date`, `date` is used (Eleventy gives every page a date).
* `site.data.x` -> `x`; `site.posts`/`site.tags`/`site.categories` -> `collections.posts`/`tagIndex`/`categoryIndex`.
* `relative_url` -> `url`; `absolute_url` -> `absoluteUrl: site.url`; `include_cached` -> `include`.
* `strftime %Z` (not supported by LiquidJS) -> `include tz-abbr.html`; `%FT%T` -> `%Y-%m-%dT%H:%M:%S`.
* `response.html`, `page__meta.html`, `post_pagination.html`, `social-share.html`, `seo.html`, `feature_row.html`:
  small rewrites for the same reasons (documents are passed as `post`, otherwise the page's own variables).
* The Jekyll site renders incoming webmentions client-side with webmention.io's widget, so that include is copied as is.
  The one remaining plugin tag, `webmentions_head`, is inlined in `head/custom.html`. Pages that Jekyll marks with
  `page.collection` get `collection:` from `_notes.11tydata.js` / `_posts.11tydata.js`; `page.syndication` (filled by
  jekyll-webmention_io from Bridgy's responses) is computed from `outgoing.json` in `eleventy.config.js`.
* `url_encode` is overridden to match Ruby (`!'()~` are percent-encoded).
* Include files without an extension (`feature_row`, `nav_list`, ...) got `.html`.
* Pages `feed.markdown` / `notes.markdown`: front matter key `collections:` -> `feed_collections:` (`collections` is reserved by Eleventy).
* `_posts/2023-05-04-projects.markdown`: the first image (raw `<a>` wrapping a markdown image) is now a markdown link,
  because markdown-it does not parse markdown inside a block that starts with raw inline HTML (kramdown does).
* `src/assets/js/lunr/lunr-en.js`, `lunr-gr.js`, `lunr-store.js` became templates in `src/_generated`.

## Where the output intentionally differs from the Jekyll site

Verified with `scripts/compare-sites.mjs` against a production Jekyll build (all but 3 files identical after
normalizing whitespace and `<img />` vs `<img>`, apart from the extra redirect pages). The remaining differences:

* **Atom feed**: `<category term="[&quot;Research&quot;]">` (a jekyll-feed quirk when `category:` is a list) is now `Research`.
* **CSS**: the same Sass compiled by Dart Sass; rules are equal apart from ordering (`a:focus,button:focus`) and
  `transparent` written as `rgba(0,0,0,0)`.
* `README.md` is no longer published at `/README.md` (Jekyll copied it by accident).
* Search index excerpts differ only in whitespace.

## Secrets and workflows

* No webmention.io API key is needed: incoming webmentions are rendered in the browser.
* `.github/workflows/eleventy.yml` replaces `jekyll.yml`; `netlify-build-and-push.yml` builds with Eleventy and no longer
  sends webmentions (the Pages workflow does, after its Cloudflare Pages deploy, after its deploy; the old Netlify job sent them before deploying).
* First run: `src/_data/outgoing.json` was migrated from `outgoing.yml` so nothing already sent or syndicated is
  sent again (`node scripts/migrate-jekyll-webmention-data.mjs <old outgoing.yml>`). `received.yml`, `lookups.yml`
  and `bad_uris.yml` are no longer used.
