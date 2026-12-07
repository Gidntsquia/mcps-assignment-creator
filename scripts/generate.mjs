#!/usr/bin/env node
// Usage: node scripts/generate.mjs "<request>" <outdir>   (scripts/generate.sh calls this)
import { generate } from './lib/driver.mjs';

const [request, outdir] = process.argv.slice(2);
if (!request || !outdir) {
  console.error('usage: scripts/generate.sh "<request>" <outdir>');
  process.exit(2);
}
try {
  process.exit(await generate(request, outdir));
} catch (e) {
  console.log(`failed: ${e.message}`);
  process.exit(1);
}
