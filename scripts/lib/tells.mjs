import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stringFields } from './schema.mjs';

const TELLS_PATH = fileURLToPath(new URL('../../data/ai-tells.json', import.meta.url));

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function loadTells(path = TELLS_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  return raw.map((t) => {
    const src = t.regex || `\\b${escapeRe(t.match).replace(/'/g, "['’]")}\\b`;
    return { ...t, re: new RegExp(src, 'giu') };
  });
}

// Returns [{path, text, match, tell, entry}] for every hit of the tells list in the text.
export function flagText(path, text, tells = loadTells()) {
  const hits = [];
  for (const t of tells) {
    t.re.lastIndex = 0;
    for (const m of text.matchAll(t.re)) {
      const found = m[0].replace(/^[.!?\s]+/, '');
      hits.push({ path, text, match: found || m[0], tell: t.tell, entry: t.match });
    }
  }
  return hits;
}

export function flagAssignment(a, tells = loadTells()) {
  return stringFields(a).flatMap(([p, s]) => flagText(p, s, tells));
}

export function formatHit(h) {
  return `${h.path}: "${h.match}" (${h.tell}: ${h.entry})`;
}
