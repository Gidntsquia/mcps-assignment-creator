#!/usr/bin/env node
// Usage: node scripts/validate.mjs <assignment.json>
// Exits 0 when the assignment fits the schema and the word caps. Otherwise prints each
// violation with its field path and exits 1.
import { readFileSync } from "node:fs";
import { validate } from "./lib/schema.mjs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/validate.mjs <assignment.json>");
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
  for (const p of problems) console.log(`${p.path}: ${p.message}`);
  console.log(`invalid: ${problems.length} problem(s) in ${file}`);
  process.exit(1);
}
console.log(`valid: ${file}`);
