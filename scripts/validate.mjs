#!/usr/bin/env node
// Usage: node scripts/validate.mjs <assignment.json>
// Exits 0 when the assignment fits the schema and word caps; otherwise prints each violation.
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
  console.error(`(root): not readable JSON: ${e.message}`);
  process.exit(1);
}
const errors = validate(a);
for (const e of errors) console.log(`${e.path}: ${e.message}`);
if (errors.length) process.exit(1);
console.log(`valid: ${file}`);
