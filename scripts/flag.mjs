#!/usr/bin/env node
// Usage: node scripts/flag.mjs <assignment.json>
// Exits 0 when no entry of data/ai-tells.json is found in an AI-written field;
// otherwise prints each hit (field path, matched text) and exits 1.
import { readFileSync } from "node:fs";
import { flagAssignment, formatHit } from "./lib/tells.mjs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/flag.mjs <assignment.json>");
  process.exit(2);
}
let a;
try {
  a = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  console.error(`(root): not readable JSON: ${e.message}`);
  process.exit(1);
}
const hits = flagAssignment(a);
for (const h of hits) console.log(formatHit(h));
if (hits.length) process.exit(1);
console.log(`no AI tells found: ${file}`);
