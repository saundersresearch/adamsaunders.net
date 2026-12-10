// Replaces the Jekyll `defaults:` (scope: type: posts) and `permalink:` settings.
import { firstParagraph } from "../../lib/markdown.js";
import { datedPermalink, titleFromFilename, asList } from "../../lib/permalinks.js";
import { references } from "../../lib/references.js";

export default {
  permalink: datedPermalink("/posts"), // /posts/:year/:month/:day/:title/
  layout: "single",
  author_profile: true,
  read_time: false,
  comments: true,
  share: true,
  related: false,
  webmentions: true,
  bridgy_fed: true,
  // Jekyll collection documents always have `date` and `id`
  collection: "posts", // Jekyll's page.collection (the reply form and webmentions only show for collection documents)
  siblings_collection: "posts", // used by post_pagination.html (Jekyll's page.previous / page.next)
  eleventyComputed: {
    references,
    title: (data) => data.title || titleFromFilename(data), // `data.title` is "" when unset
    // Jekyll falls back to the first paragraph when no excerpt is given
    excerpt: (data) => data.excerpt || firstParagraph(data.page.rawInput),
    tags: (data) => asList(data.tags),
    categories: (data) => asList(data.categories || data.category),
    date: (data) => data.page.date,
    id: (data) => (data.page.url || "").replace(/\/$/, ""),
  },
};
