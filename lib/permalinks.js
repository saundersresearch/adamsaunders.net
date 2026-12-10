// Jekyll's `permalink: /prefix/:year/:month/:day/:title/` (and `:slug`) for
// collection documents, using the site timezone.
import { DateTime } from "luxon";

const TIMEZONE = "America/Chicago";

// "2022-08-14-ORNL-internship.md" -> "ORNL-internship"; "1769306354.md" -> "1769306354"
const baseName = (inputPath) =>
  inputPath.split("/").pop().replace(/\.[^.]+$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");

// Jekyll's default slugify: lowercase, runs of non-alphanumerics become "-"
const slugify = (s) =>
  s.replace(/[^\p{L}\p{M}\p{Nd}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase();

// Jekyll gives every collection document a title when none is set: the slug,
// split on "-" and capitalized ("random-wire-antenna" -> "Random Wire Antenna")
export const titleFromFilename = (data) =>
  baseName(data.page.inputPath).split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");

// Jekyll turns `tags: foo bar` (a string) into ["foo", "bar"]
export const asList = (v) => (v == null ? [] : typeof v === "string" ? v.split(/\s+/).filter(Boolean) : v);

export const datedPermalink = (prefix, { slug = false } = {}) => (data) => {
  const d = DateTime.fromJSDate(data.page.date, { zone: TIMEZONE });
  const name = baseName(data.page.inputPath);
  return `${prefix}/${d.toFormat("yyyy/LL/dd")}/${slug ? slugify(name) : name}/`;
};
