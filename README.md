# Adam Saunders professional website

Professional website for Adam Saunders, built with [Eleventy](https://www.11ty.dev/) (migrated from Jekyll
with the [Minimal Mistakes](https://github.com/mmistakes/minimal-mistakes) theme; the theme's layouts, includes
and Sass now live in `src/`). Icons from [Twemoji](https://twemoji.twitter.com/) licensed under
[CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Working on the site

```sh
npm ci
npm start                        # builds the CSS, then serves http://localhost:8080 and rebuilds on changes
npm run build                    # production build into _site/
```

## Layout

| Path | What |
| --- | --- |
| `src/_posts`, `src/_notes`, `src/_pages` | content (unchanged from the Jekyll site) |
| `src/_layouts`, `src/_includes`, `src/_sass` | the theme plus your own overrides |
| `src/_data/site.yml` | site settings (was `_config.yml`) |
| `src/_data/outgoing.json` | results of sending webmentions (Bridgy syndication URLs), exposed to pages as `syndication` |
| `src/_generated` | feeds, sitemap, robots.txt, redirect pages, Lunr search index |
| `eleventy.config.js`, `lib/` | Eleventy configuration |
| `scripts/` | webmention sender, one-off migration, site comparison |

## Webmentions

* **Receiving**: rendered in the browser by webmention.io's widget (`src/_includes/webmentions.html`), the same as the
  Jekyll site. Pages also carry the `webmention`/`pingback` links, `webmention:redirected_from` metas and, for
  `bridgy_fed: true` pages, the Bridgy Fed `rel="alternate"` link (`src/_includes/head/custom.html`).
* **Replying**: `src/_includes/reply.html` (notes and posts) offers a webmention form, a commentpara.de/Quill
  comment button and "See post on ..." buttons for each syndication URL, plus a Fediverse note for Bridgy Fed.
* **Sending / syndication**: `npm run webmention:send` (run by the workflow after each deploy, see
  `scripts/send-webmentions.mjs`). It sends to the targets in `webmentions.syndication` in `site.yml`
  (Bridgy Publish, Bridgy Fed, IndieNews) once per page and stores each response, mapped with the target's
  `response_mapping`, in `src/_data/outgoing.json`; the layouts show these as "Syndicated to ...". Every other
  link in a post or note is discovered and sent with [`@remy/webmention`](https://github.com/remy/webmention.app).
  Use `--dry-run` to see what would be sent.

## Checking against the Jekyll site

```sh
(cd ../adamsaunders.net && JEKYLL_ENV=production bundle exec jekyll build --baseurl "" -d /tmp/jekyll-site)
npm run build
node scripts/compare-sites.mjs /tmp/jekyll-site _site
```

See [MIGRATION.md](MIGRATION.md) for what changed and the known differences.
