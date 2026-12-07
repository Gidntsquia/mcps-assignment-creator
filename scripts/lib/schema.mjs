// Assignment schema, word caps and the validator.
// One place defines what an assignment JSON looks like for all four types.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const loadJson = (rel) => JSON.parse(readFileSync(join(ROOT, rel), "utf8"));

export const TYPES = ["worksheet", "lab", "quiz", "cer"];

// Word caps for AI-written fields ("Looser" limits from the directive).
export const CAPS = {
  question: 45, // question or prompt
  choice: 20, // answer choice
  step: 30, // lab step
  rubric: 25, // rubric cell
  key: 40, // answer-key entry
  scenario: 40, // one scenario field (lab, CER)
  title: 12,
  label: 8, // table column, rubric criterion
  level: 5, // rubric level name
  list: 20, // material, safety rule, data cell
  meta: 12 // unit name and other metadata
};
export const MAX_SENTENCES = 3;

// Fields that come from the data files, not the AI. The flagger and critic skip them.
export const META_FIELDS = new Set(["type", "grade", "unit", "standard", "estimated_minutes"]);

const str = (cap) => ({ t: "str", cap });
const arr = (of, min, max) => ({ t: "arr", of, min, max });
const obj = (props, optional = []) => ({ t: "obj", props, optional });

const item = obj({ prompt: str(CAPS.question), choices: arr(str(CAPS.choice), 2, 5), answer: str(CAPS.key) }, ["choices"]);
const rubric = obj({
  levels: arr(str(CAPS.level), 2, 4),
  rows: arr(obj({ criterion: str(CAPS.label), cells: arr(str(CAPS.rubric), 2, 4) }), 1, 6)
});
const common = {
  type: { t: "enum", values: TYPES },
  title: str(CAPS.title),
  grade: { t: "enum", values: ["6", "7", "8"] },
  unit: str(CAPS.meta),
  standard: { t: "pattern", re: /^MS-(PS|LS|ESS|ETS)\d-\d+$/ },
  estimated_minutes: { t: "int", min: 5, max: 90 }
};

export const SCHEMAS = {
  worksheet: obj({ ...common, items: arr(item, 3, 15) }),
  quiz: obj({ ...common, items: arr(item, 3, 20), rubric }),
  lab: obj(
    {
      ...common,
      question: str(CAPS.question),
      scenario: str(CAPS.scenario),
      materials: arr(str(CAPS.list), 1, 15),
      safety: arr(str(CAPS.list), 1, 6),
      steps: arr(str(CAPS.step), 3, 15),
      data_table: obj({ columns: arr(str(CAPS.label), 2, 6), rows: { t: "int", min: 1, max: 12 } }),
      analysis: arr(obj({ prompt: str(CAPS.question), answer: str(CAPS.key) }), 2, 8),
      expected_results: str(CAPS.key),
      rubric
    },
    ["scenario", "expected_results"]
  ),
  cer: obj(
    {
      ...common,
      scenario: str(CAPS.scenario),
      data: obj({ columns: arr(str(CAPS.label), 2, 6), rows: arr(arr(str(CAPS.list), 2, 6), 1, 10) }),
      prompt: str(CAPS.question),
      sample: obj({ claim: str(CAPS.key), evidence: str(CAPS.key), reasoning: str(CAPS.key) }),
      rubric
    },
    ["data"]
  )
};

export const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;

// Counts sentences: a run of text ending in . ! or ? followed by space or end.
// Decimals such as 3.5 do not end a sentence.
export function sentenceCount(s) {
  const parts = s.trim().split(/(?<=[.!?])["')\]]?\s+(?=\S)/).filter((p) => /[A-Za-z]/.test(p));
  return parts.length;
}

function check(spec, value, path, errors) {
  const at = path || "(root)";
  switch (spec.t) {
    case "str":
      if (typeof value !== "string" || !value.trim()) return errors.push({ path: at, message: "must be non-empty text" });
      if (wordCount(value) > spec.cap) errors.push({ path: at, message: `has ${wordCount(value)} words; the cap is ${spec.cap}` });
      if (sentenceCount(value) > MAX_SENTENCES)
        errors.push({ path: at, message: `has ${sentenceCount(value)} sentences; the cap is ${MAX_SENTENCES}` });
      return;
    case "int":
      if (!Number.isInteger(value) || value < spec.min || value > spec.max)
        errors.push({ path: at, message: `must be a whole number from ${spec.min} to ${spec.max}` });
      return;
    case "enum":
      if (!spec.values.includes(value)) errors.push({ path: at, message: `must be one of ${spec.values.join(", ")}` });
      return;
    case "pattern":
      if (typeof value !== "string" || !spec.re.test(value)) errors.push({ path: at, message: "must be an NGSS middle school code such as MS-LS1-2" });
      return;
    case "arr":
      if (!Array.isArray(value)) return errors.push({ path: at, message: "must be a list" });
      if (value.length < spec.min || value.length > spec.max)
        errors.push({ path: at, message: `must have ${spec.min} to ${spec.max} entries; it has ${value.length}` });
      value.forEach((v, i) => check(spec.of, v, `${path}[${i}]`, errors));
      return;
    case "obj":
      if (!value || typeof value !== "object" || Array.isArray(value)) return errors.push({ path: at, message: "must be an object" });
      for (const k of Object.keys(spec.props)) {
        const p = path ? `${path}.${k}` : k;
        if (value[k] === undefined) {
          if (!spec.optional.includes(k)) errors.push({ path: p, message: "is missing" });
        } else check(spec.props[k], value[k], p, errors);
      }
      for (const k of Object.keys(value)) {
        if (!(k in spec.props)) errors.push({ path: path ? `${path}.${k}` : k, message: "is not a known field" });
      }
      return;
  }
}

// Returns a list of {path, message}. Empty list means the assignment is valid.
export function validate(a, { curriculum = loadJson("data/curriculum.json"), policy = loadJson("data/mcps-policy.json") } = {}) {
  const errors = [];
  if (!a || typeof a !== "object" || Array.isArray(a)) return [{ path: "(root)", message: "must be a JSON object" }];
  if (!TYPES.includes(a.type)) return [{ path: "type", message: `must be one of ${TYPES.join(", ")}` }];
  check(SCHEMAS[a.type], a, "", errors);

  // Cross-field rules.
  const items = Array.isArray(a.items) ? a.items : [];
  items.forEach((it, i) => {
    if (it && Array.isArray(it.choices) && typeof it.answer === "string") {
      const ok = it.choices.some((c) => typeof c === "string" && it.answer.trim().toLowerCase().startsWith(c.trim().toLowerCase()));
      if (!ok) errors.push({ path: `items[${i}].answer`, message: "must start with the text of the correct choice" });
    }
  });
  if (a.type === "quiz" && items.length && !items.some((it) => it && !it.choices))
    errors.push({ path: "items", message: "a quiz needs at least one short-answer item (no choices) for the rubric" });
  const rub = a.rubric;
  if (rub && Array.isArray(rub.levels) && Array.isArray(rub.rows)) {
    rub.rows.forEach((r, i) => {
      if (r && Array.isArray(r.cells) && r.cells.length !== rub.levels.length)
        errors.push({ path: `rubric.rows[${i}].cells`, message: `must have one cell per level (${rub.levels.length})` });
    });
    if (a.type === "cer") {
      const names = rub.rows.map((r) => String(r?.criterion || "").trim().toLowerCase());
      if (names.join("|") !== "claim|evidence|reasoning")
        errors.push({ path: "rubric.rows", message: "a CER rubric has exactly three rows: Claim, Evidence, Reasoning" });
    }
  }
  if (a.type === "cer" && a.data && Array.isArray(a.data.columns) && Array.isArray(a.data.rows)) {
    a.data.rows.forEach((r, i) => {
      if (Array.isArray(r) && r.length !== a.data.columns.length)
        errors.push({ path: `data.rows[${i}]`, message: `must have one cell per column (${a.data.columns.length})` });
    });
  }
  const g = curriculum.grades?.[a.grade];
  if (g && typeof a.unit === "string") {
    const unit = g.units.find((u) => u.name === a.unit);
    if (!unit) errors.push({ path: "unit", message: `is not a grade ${a.grade} unit in data/curriculum.json` });
    else if (typeof a.standard === "string" && !unit.ngss.includes(a.standard))
      errors.push({ path: "standard", message: `is not listed for the unit "${unit.name}"` });
  }
  const limit = policy.homework_minutes_limit;
  if (Number.isInteger(limit) && Number.isInteger(a.estimated_minutes) && a.estimated_minutes > limit)
    errors.push({ path: "estimated_minutes", message: `is over the MCPS homework limit of ${limit} minutes in data/mcps-policy.json` });
  return errors;
}

// Every AI-written string in the assignment, with its field path.
export function aiFields(a) {
  const out = [];
  (function walk(v, path) {
    if (typeof v === "string") out.push({ path, text: v });
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        if (!path && META_FIELDS.has(k)) continue;
        walk(x, path ? `${path}.${k}` : k);
      }
  })(a, "");
  return out;
}

// Read and write a field by path such as items[2].choices[1].
export function parsePath(path) {
  const keys = [];
  for (const m of String(path).matchAll(/([^.[\]]+)|\[(\d+)\]/g)) keys.push(m[2] !== undefined ? Number(m[2]) : m[1]);
  return keys;
}
export function getPath(o, path) {
  return parsePath(path).reduce((v, k) => (v == null ? undefined : v[k]), o);
}
export function setPath(o, path, value) {
  const keys = parsePath(path);
  let v = o;
  for (const k of keys.slice(0, -1)) {
    if (v == null) return false;
    v = v[k];
  }
  const last = keys.at(-1);
  if (v == null || typeof v[last] !== "string") return false;
  v[last] = value;
  return true;
}
