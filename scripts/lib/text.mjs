// Small text helpers shared by the validator, flagger and renderer.

export function wordCount(s) {
  const t = String(s).trim();
  return t ? t.split(/\s+/).length : 0;
}

// A sentence ends with . ! or ? followed by a space or the end of the text.
// Decimals such as 2.5 do not end a sentence.
export function sentenceCount(s) {
  const t = String(s).trim();
  if (!t) return 0;
  const parts = t.split(/[.!?]+(?:["')\]]*)(?:\s+|$)/).filter((p) => p.trim());
  return parts.length;
}

// Every string in an object, with a path such as items[2].question.
export function walkStrings(obj, base = "") {
  const out = [];
  if (typeof obj === "string") {
    out.push({ path: base, value: obj });
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => out.push(...walkStrings(v, `${base}[${i}]`)));
  } else if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      out.push(...walkStrings(v, base ? `${base}.${k}` : k));
    }
  }
  return out;
}

// Read or write a value by a path such as items[2].question.
function splitPath(path) {
  return path.match(/[^.[\]]+/g).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

export function getPath(obj, path) {
  let cur = obj;
  for (const p of splitPath(path)) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

export function setPath(obj, path, value) {
  const parts = splitPath(path);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== "object") return false;
    cur = cur[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (!(last in cur)) return false;
  cur[last] = value;
  return true;
}
