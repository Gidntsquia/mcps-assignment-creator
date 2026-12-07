#!/usr/bin/env node
// Usage: node scripts/flag.mjs <assignment.json>
// Exits 0 when no entry of data/ai-tells.json is found. Otherwise prints each hit
// (field path, matched text, the tell) and exits 1.
import { readFileSync } from "node:fs";
import { findTells } from "./lib/tells.mjs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/flag.mjs <assignment.json>");
  process.exit(2);
}
let a;
try {
  a = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  console.error(`${file}: cannot read JSON: ${e.message}`);
  process.exit(1);
}
const hits = findTells(a);
if (hits.length) {
  for (const h of hits) console.log(`${h.path}: "${h.match}" (${h.tell})`);
  console.log(`flagged: ${hits.length} AI tell(s) in ${file}`);
  process.exit(1);
}
console.log(`clean: ${file}`);
