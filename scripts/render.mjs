#!/usr/bin/env node
// Usage: node scripts/render.mjs <assignment.json> <outdir>
// Writes the student sheet and teacher page as HTML and .docx. No AI call.
// Edit assignment.json by hand and run this again to change any wording.
import { readFileSync } from 'node:fs';
import { validate } from './lib/schema.mjs';
import { writeRendered } from './lib/render.mjs';

const [file, outdir] = process.argv.slice(2);
if (!file || !outdir) {
  console.error('usage: node scripts/render.mjs <assignment.json> <outdir>');
  process.exit(2);
}
let a;
try {
  a = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`${file}: not readable JSON (${e.message})`);
  process.exit(1);
}
// Caps bind the AI, not the teacher: a hand edit that runs long is rendered with a warning.
const errors = validate(a);
for (const e of errors) console.error(`warning: ${e}`);
let written;
try {
  written = writeRendered(a, outdir);
} catch (e) {
  console.error(`${file} could not be rendered: ${e.message}`);
  process.exit(1);
}
console.log(`wrote ${written.join(', ')}`);
