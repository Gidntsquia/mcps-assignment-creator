#!/usr/bin/env node
// Usage: node scripts/render.mjs <assignment.json> <outdir>
// Writes assignment.html, assignment.docx, answer-key.html and answer-key.docx from the
// JSON with no AI call. Edit assignment.json by hand and run this again to re-render.
import { readFileSync } from "node:fs";
import { validate } from "./lib/schema.mjs";
import { renderAll } from "./lib/render.mjs";

const [file, outdir] = process.argv.slice(2);
if (!file || !outdir) {
  console.error("usage: node scripts/render.mjs <assignment.json> <outdir>");
  process.exit(2);
}
let a;
try {
  a = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  console.error(`${file}: cannot read JSON: ${e.message}`);
  process.exit(1);
}
const problems = validate(a);
if (problems.length) {
  for (const p of problems) console.error(`${p.path}: ${p.message}`);
  console.error(`not rendered: fix the ${problems.length} problem(s) above in ${file}`);
  process.exit(1);
}
const files = renderAll(a, outdir);
console.log(`wrote ${files.join(", ")}`);
