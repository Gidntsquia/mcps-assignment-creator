// The word-list flagger. Reads data/ai-tells.json and finds every entry in an assignment.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { walkStrings } from "./text.mjs";

const TELLS_PATH = fileURLToPath(new URL("../../data/ai-tells.json", import.meta.url));

let cache;
export function loadTells() {
  if (!cache) {
    cache = JSON.parse(readFileSync(TELLS_PATH, "utf8")).map((t) => ({
      ...t,
      re: new RegExp(t.pattern, "giu")
    }));
  }
  return cache;
}

// Every hit in one piece of text: [{ id, tell, match }].
export function findInText(text) {
  const hits = [];
  for (const t of loadTells()) {
    t.re.lastIndex = 0;
    for (const m of String(text).matchAll(t.re)) {
      hits.push({ id: t.id, tell: t.tell, match: m[0] });
    }
  }
  return hits;
}

// Every hit in an assignment: [{ path, id, tell, match }].
export function findTells(assignment) {
  const hits = [];
  for (const { path, value } of walkStrings(assignment)) {
    for (const h of findInText(value)) hits.push({ path, ...h });
  }
  return hits;
}
