// Word-list flagger: finds entries of data/ai-tells.json in text.
import { loadJson, aiFields } from "./schema.mjs";

export function loadTells() {
  return loadJson("data/ai-tells.json").map((t) => ({ ...t, re: new RegExp(t.pattern, "gimu") }));
}

// Hits in one piece of text: [{label, tell, match}]
export function findTells(text, tells = loadTells()) {
  const hits = [];
  for (const t of tells) {
    t.re.lastIndex = 0;
    for (const m of text.matchAll(t.re)) hits.push({ label: t.label, tell: t.tell, plain: t.plain, match: m[0].trim() || m[0] });
  }
  return hits;
}

// Hits across every AI-written field: [{path, label, tell, match}]
export function flagAssignment(a, tells = loadTells()) {
  const out = [];
  for (const f of aiFields(a)) for (const h of findTells(f.text, tells)) out.push({ path: f.path, ...h });
  return out;
}

export const formatHit = (h) => `${h.path}: "${h.match}" (${h.label}: ${h.tell})`;
