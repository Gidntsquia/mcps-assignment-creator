// The assignment schema and the word caps ("Looser" limits from the directive).
// validate(assignment) returns a list of { path, message }. An empty list means valid.

import { wordCount, sentenceCount } from "./text.mjs";

export const TYPES = ["worksheet", "lab", "quiz", "cer"];
export const CATEGORIES = ["All Tasks", "Practice/Preparation"];
export const RUBRIC_LEVELS = 4; // score columns 4, 3, 2, 1
export const CER_ROWS = ["Claim", "Evidence", "Reasoning"];

export const CAPS = {
  question: 45, // question or prompt
  choice: 20, // answer choice
  step: 30, // lab step (also safety rules)
  rubric: 25, // rubric cell
  answer: 40, // answer-key entry
  scenario: 40, // one scenario field for labs and CER tasks
  sentences: 3, // at most 3 sentences in any field
  title: 12,
  label: 8, // short labels: rubric criterion, table column, material
  cell: 12, // a filled data-table cell (CER data)
  material: 15
};

// Field specs. "text" fields carry a word cap; every text field also has the sentence cap.
const text = (cap, opt = false) => ({ kind: "text", cap, opt });
const int = (min, max, opt = false) => ({ kind: "int", min, max, opt });
const list = (of, min, max, opt = false) => ({ kind: "list", of, min, max, opt });
const obj = (fields, opt = false) => ({ kind: "obj", fields, opt });
const oneOf = (values, opt = false) => ({ kind: "enum", values, opt });
const pattern = (re, cap, opt = false) => ({ kind: "pattern", re, cap, opt });

const common = {
  type: oneOf(TYPES),
  title: text(CAPS.title),
  grade: int(6, 8),
  unit: text(CAPS.title),
  standard: pattern(/^MS-(PS|LS|ESS|ETS)\d-\d+$/, 1),
  topic: text(CAPS.title),
  estimated_minutes: int(5, 90),
  grading_category: oneOf(CATEGORIES)
};

const item = obj({
  question: text(CAPS.question),
  choices: list(text(CAPS.choice), 2, 5, true),
  answer: text(CAPS.answer)
});

const rubricRow = obj({
  criterion: text(CAPS.label),
  levels: list(text(CAPS.rubric), RUBRIC_LEVELS, RUBRIC_LEVELS)
});

export const SCHEMAS = {
  worksheet: {
    ...common,
    word_bank: list(text(4), 3, 12, true),
    items: list(item, 3, 15)
  },
  quiz: {
    ...common,
    items: list(item, 3, 20),
    rubric: list(rubricRow, 1, 5)
  },
  lab: {
    ...common,
    question: text(CAPS.question),
    scenario: text(CAPS.scenario, true),
    materials: list(text(CAPS.material), 1, 15),
    safety: list(text(CAPS.step), 1, 6),
    steps: list(text(CAPS.step), 3, 12),
    data_table: obj({
      columns: list(text(CAPS.label), 2, 6),
      rows: int(2, 10)
    }),
    analysis: list(obj({ question: text(CAPS.question), answer: text(CAPS.answer) }), 2, 8),
    expected_results: text(CAPS.answer, true),
    rubric: list(rubricRow, 2, 5)
  },
  cer: {
    ...common,
    scenario: text(CAPS.scenario),
    data: obj(
      {
        columns: list(text(CAPS.label), 2, 5),
        rows: list(list(text(CAPS.cell), 2, 5), 1, 8)
      },
      true
    ),
    prompt: text(CAPS.question),
    answer: obj({
      claim: text(CAPS.answer),
      evidence: text(CAPS.answer),
      reasoning: text(CAPS.answer)
    }),
    rubric: list(rubricRow, 3, 3)
  }
};

function check(spec, value, path, out) {
  const bad = (message) => out.push({ path, message });
  switch (spec.kind) {
    case "text":
    case "pattern": {
      if (typeof value !== "string") return bad("must be text");
      if (!value.trim()) return bad("is empty");
      const w = wordCount(value);
      if (w > spec.cap) bad(`${w} words, cap is ${spec.cap}`);
      const s = sentenceCount(value);
      if (s > CAPS.sentences) bad(`${s} sentences, cap is ${CAPS.sentences}`);
      if (spec.kind === "pattern" && !spec.re.test(value)) bad(`"${value}" is not in the expected form`);
      return;
    }
    case "int":
      if (!Number.isInteger(value)) return bad("must be a whole number");
      if (value < spec.min || value > spec.max) bad(`must be from ${spec.min} to ${spec.max}`);
      return;
    case "enum":
      if (!spec.values.includes(value)) bad(`must be one of: ${spec.values.join(", ")}`);
      return;
    case "list":
      if (!Array.isArray(value)) return bad("must be a list");
      if (value.length < spec.min || value.length > spec.max)
        bad(`has ${value.length} entries, needs ${spec.min} to ${spec.max}`);
      value.forEach((v, i) => check(spec.of, v, `${path}[${i}]`, out));
      return;
    case "obj":
      if (!value || typeof value !== "object" || Array.isArray(value)) return bad("must be an object");
      checkFields(spec.fields, value, path, out);
      return;
  }
}

function checkFields(fields, value, base, out) {
  const at = (k) => (base ? `${base}.${k}` : k);
  for (const [k, spec] of Object.entries(fields)) {
    if (value[k] === undefined || value[k] === null) {
      if (!spec.opt) out.push({ path: at(k), message: "is missing" });
      continue;
    }
    check(spec, value[k], at(k), out);
  }
  for (const k of Object.keys(value)) {
    if (!(k in fields)) out.push({ path: at(k), message: "is not a field of this assignment type" });
  }
}

export function validate(a) {
  const out = [];
  if (!a || typeof a !== "object" || Array.isArray(a)) {
    return [{ path: "(root)", message: "must be a JSON object" }];
  }
  if (!TYPES.includes(a.type)) {
    return [{ path: "type", message: `must be one of: ${TYPES.join(", ")}` }];
  }
  checkFields(SCHEMAS[a.type], a, "", out);

  // Choice items: the answer names one of the choices (its text or its letter).
  if (Array.isArray(a.items)) {
    a.items.forEach((it, i) => {
      if (it && Array.isArray(it.choices) && typeof it.answer === "string") {
        const letters = it.choices.map((_, j) => String.fromCharCode(65 + j));
        const ans = it.answer.trim();
        const ok =
          it.choices.some((c) => c.trim().toLowerCase() === ans.toLowerCase()) ||
          letters.some((L) => new RegExp(`^${L}(?:[.)]|$|\\s)`, "i").test(ans));
        if (!ok) out.push({ path: `items[${i}].answer`, message: "does not match any of the choices" });
      }
    });
  }
  // CER rubric rows are Claim, Evidence, Reasoning in that order.
  if (a.type === "cer" && Array.isArray(a.rubric) && a.rubric.length === 3) {
    a.rubric.forEach((r, i) => {
      if (r && r.criterion !== CER_ROWS[i])
        out.push({ path: `rubric[${i}].criterion`, message: `must be "${CER_ROWS[i]}"` });
    });
  }
  // A CER data table has the same number of cells in each row as columns.
  if (a.type === "cer" && a.data && Array.isArray(a.data.columns) && Array.isArray(a.data.rows)) {
    a.data.rows.forEach((r, i) => {
      if (Array.isArray(r) && r.length !== a.data.columns.length)
        out.push({ path: `data.rows[${i}]`, message: `has ${r.length} cells, table has ${a.data.columns.length} columns` });
    });
  }
  return out;
}

// A plain-language description of the schema for the AI prompt.
export function schemaText(type) {
  const lines = [];
  const describe = (spec, path, depth) => {
    const pad = "  ".repeat(depth);
    const opt = spec.opt ? " (optional)" : "";
    switch (spec.kind) {
      case "text":
        lines.push(`${pad}${path}: text, at most ${spec.cap} words and ${CAPS.sentences} sentences${opt}`);
        break;
      case "pattern":
        lines.push(`${pad}${path}: code such as MS-LS1-2${opt}`);
        break;
      case "int":
        lines.push(`${pad}${path}: whole number ${spec.min} to ${spec.max}${opt}`);
        break;
      case "enum":
        lines.push(`${pad}${path}: one of ${spec.values.map((v) => JSON.stringify(v)).join(", ")}${opt}`);
        break;
      case "list":
        lines.push(`${pad}${path}: list of ${spec.min} to ${spec.max}${opt}, each:`);
        describe(spec.of, "-", depth + 1);
        break;
      case "obj":
        lines.push(`${pad}${path}: object${opt} with:`);
        for (const [k, s] of Object.entries(spec.fields)) describe(s, k, depth + 1);
        break;
    }
  };
  for (const [k, s] of Object.entries(SCHEMAS[type])) describe(s, k, 0);
  return lines.join("\n");
}
