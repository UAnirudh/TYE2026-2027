// Validate the static GitHub Pages build before it is uploaded.
//
//   node scripts/check-site.mjs
//
// Checks that every local href/src in site/ resolves to a real file, that the
// JavaScript files parse, that no root-relative URL would break under the
// /REPOSITORY/ subpath, and that required pages and metadata exist. Exits
// non-zero on the first category of failure so a broken build is never deployed.

import { readFile, stat } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..", "site");
const problems = [];

const htmlFiles = ["index.html", "demo.html", "404.html"];
const jsFiles = [
  "assets/js/demo-data.js",
  "assets/js/demo-store.js",
  "assets/js/ui.js",
  "assets/js/demo.js",
  "assets/js/showcase.js",
];

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

for (const file of [...htmlFiles, "robots.txt", "sitemap.xml", "assets/favicon.svg", "assets/css/site.css"]) {
  if (!(await exists(join(root, file)))) problems.push(`missing required file: ${file}`);
}

for (const file of jsFiles) {
  const path = join(root, file);
  if (!(await exists(path))) {
    problems.push(`missing script: ${file}`);
    continue;
  }
  try {
    execFileSync(process.execPath, ["--check", path], { stdio: "pipe" });
  } catch (error) {
    problems.push(`syntax error in ${file}: ${String(error.stderr ?? error.message).trim().split("\n")[0]}`);
  }
}

for (const page of htmlFiles) {
  const path = join(root, page);
  if (!(await exists(path))) continue;
  const html = await readFile(path, "utf8");

  // Root-relative URLs work on a user site but break on a project site.
  for (const match of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    problems.push(`${page}: root-relative URL would break under a repository subpath: ${match[1]}`);
  }

  for (const match of html.matchAll(/(?:href|src)="([^"#?][^"]*)"/g)) {
    const url = match[1];
    if (/^(https?:|mailto:|tel:|data:|#)/.test(url)) continue;
    const clean = url.split("#")[0].split("?")[0];
    if (!clean) continue;
    const target = resolve(dirname(path), clean);
    if (!(await exists(target)) && !(await exists(join(target, "index.html")))) {
      problems.push(`${page}: broken local reference: ${url}`);
    }
  }

  if (!/<html lang="en"/.test(html)) problems.push(`${page}: missing lang attribute`);
  if (!/<title>[^<]+<\/title>/.test(html)) problems.push(`${page}: missing title`);
}

const index = await readFile(join(root, "index.html"), "utf8");
for (const required of ["og:title", "og:description", "og:image", "canonical"]) {
  if (!index.includes(required)) problems.push(`index.html: missing ${required} metadata`);
}
if (!index.includes("./demo.html")) problems.push("index.html: no link to the interactive demonstration");

const demo = await readFile(join(root, "demo.html"), "utf8");
if (!/noindex/.test(demo)) problems.push("demo.html: demonstration must be marked noindex");

if (problems.length) {
  console.error("Site check failed:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`Site check passed: ${htmlFiles.length} pages, ${jsFiles.length} scripts, all local references resolve.`);
