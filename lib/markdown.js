// The site's markdown renderer (Jekyll used kramdown).
import markdownIt from "markdown-it";
import markdownItAttrs from "markdown-it-attrs";
import markdownItAnchor from "markdown-it-anchor";
import markdownItFootnote from "markdown-it-footnote";

// kramdown's automatic heading ids: lowercase, drop punctuation, spaces to hyphens
const kramdownId = (s) =>
  s.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");

export const md = markdownIt({ html: true, linkify: false, typographer: true })
  .use(markdownItAttrs, { leftDelimiter: "{:", rightDelimiter: "}" }) // kramdown inline attribute lists: {: style="..."}
  .use(markdownItAnchor, { tabIndex: false, slugify: kramdownId })
  .use(markdownItFootnote);

// Jekyll's automatic `excerpt`: the first paragraph of the document, converted
export const firstParagraph = (rawInput = "") => md.render(rawInput.trimStart().split(/\n\n/)[0]);
