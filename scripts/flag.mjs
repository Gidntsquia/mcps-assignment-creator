#!/usr/bin/env node
// Usage: node scripts/flag.mjs <assignment.json>
// Exits 0 when no entry of data/ai-tells.json appears in any field.
import { readFileSync } from 'node:fs';
import { flagAssignment, formatHit } from './lib/tells.mjs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/flag.mjs <assignment.json>');
  process.exit(2);
}
let a;
try {
  a = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`${file}: not readable JSON (${e.message})`);
  process.exit(1);
}
const hits = flagAssignment(a);
if (hits.length) {
  for (const h of hits) console.log(formatHit(h));
  console.log(`${hits.length} AI tell(s) found in ${file}`);
  process.exit(1);
}
console.log(`ok: no AI tells found in ${file}`);
