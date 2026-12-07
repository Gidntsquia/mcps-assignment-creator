#!/usr/bin/env node
// Usage: node scripts/render.mjs <assignment.json> <outdir>
// Writes assignment.html, assignment.docx, answer-key.html and answer-key.docx from the JSON.
// Edit the JSON by hand and run this again to change any wording; no AI is involved.
import { readFileSync } from "node:fs";
import { validate } from "./lib/schema.mjs";
import { renderAll } from "./lib/render.mjs";

const [file, outdir] = process.argv.slice(2);
if (!file || !outdir) {
  console.error("usage: node scripts/render.mjs <assignment.json> <outdir>");
  process.exit(2);
}
const a = JSON.parse(readFileSync(file, "utf8"));
const errors = validate(a);
if (errors.length) {
  for (const e of errors) console.error(`${e.path}: ${e.message}`);
  console.error("not rendered: fix the fields above and run again");
  process.exit(1);
}
console.log(`wrote ${renderAll(a, outdir).join(" ")}`);
