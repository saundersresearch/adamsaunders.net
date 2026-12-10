// Static files listed in sitemap.xml (jekyll-sitemap listed the PDFs, using their modification time)
import fs from "node:fs";

export default fs
  .readdirSync("src/assets/pdf")
  .filter((name) => name.endsWith(".pdf"))
  .sort()
  .map((name) => ({ path: `/assets/pdf/${name}`, modified: fs.statSync(`src/assets/pdf/${name}`).mtime }));
