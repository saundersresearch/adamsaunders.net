// Replaces the Jekyll `defaults:` (scope: path _notes) and the `notes` collection settings.
import { datedPermalink, titleFromFilename, asList } from "../../lib/permalinks.js";
import { references } from "../../lib/references.js";

export default {
  permalink: datedPermalink("/notes", { slug: true }), // /notes/:year/:month/:day/:slug/
  layout: "note",
  author_profile: true,
  read_time: false,
  comments: true,
  share: true,
  related: false,
  webmentions: true,
  bridgy_fed: true,
  "bridgy-omit-link": "maybe",
  excerpt: "",
  // Jekyll collection documents always have `date` and `id`
  collection: "notes", // Jekyll's page.collection (the reply form and webmentions only show for collection documents)
  siblings_collection: "notes", // used by post_pagination.html (Jekyll's page.previous / page.next)
  eleventyComputed: {
    references,
    title: (data) => data.title || titleFromFilename(data), // `data.title` is "" when unset
    tags: (data) => asList(data.tags),
    categories: (data) => asList(data.categories || data.category),
    date: (data) => data.page.date,
    id: (data) => (data.page.url || "").replace(/\/$/, ""),
  },
};
