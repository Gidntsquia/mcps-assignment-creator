// Turns an assignment JSON into a list of blocks for the student sheet and the teacher page.
// All fixed wording (headings, directions, labels) lives here, written plainly.
// The HTML and Word writers draw the same blocks, so both files always match.
import { loadJson } from "./schema.mjs";

export const TEXT = {
  nameLine: ["Name", "Date", "Period"],
  gradeLine: (g) => `Grade ${g} Science`,
  keyTitle: (t) => `Answer Key: ${t}`,
  teacherOnly: "Teacher page. Do not hand out.",
  dirWorksheet: "Answer each question. For multiple choice, circle the letter of the best answer. Write short answers in complete sentences.",
  dirQuiz: "Work on your own. Circle the letter of the best answer. Write short answers in complete sentences.",
  dirLab: "Read the question and the procedure before you start. Record your measurements in the data table.",
  dirCer: "Read the scenario and the data. Then answer the question with a claim, evidence and reasoning.",
  question: "Question",
  background: "Background",
  materials: "Materials",
  safety: "Safety",
  procedure: "Procedure",
  dataTable: "Data Table",
  analysis: "Analysis Questions",
  scenario: "Scenario",
  data: "Data",
  claim: "Claim",
  claimHint: "One sentence that answers the question.",
  evidence: "Evidence",
  evidenceHint: "Data or facts from the scenario that support your claim.",
  reasoning: "Reasoning",
  reasoningHint: "Explain how your evidence supports your claim. Use science ideas from class.",
  category: "Grading category:",
  time: "Estimated time:",
  minutes: (n) => `${n} minutes`,
  unit: "Unit:",
  standard: "Standard:",
  completionNote: "MCPS allows work in this category to be graded for completion.",
  answerKey: "Answer Key",
  expected: "Expected Results",
  sampleAnswer: "Sample Answer",
  rubric: "Rubric",
  part: "Part",
  criterion: "Criterion",
  sourceNote: "Grading category follows MCPS Regulation IKA-RA and the 2025-2026 MCPS grading guidance."
};

// Every fixed string a student or teacher can read, for the plain-wording test.
export function fixedText() {
  const out = [];
  for (const v of Object.values(TEXT)) {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) out.push(...v);
    else out.push(v("X"));
  }
  return out;
}

const letters = "ABCDEFGH";
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function header(a) {
  return [
    { k: "title", text: a.title },
    { k: "subtitle", text: TEXT.gradeLine(a.grade) },
    { k: "nameline", labels: TEXT.nameLine }
  ];
}

function questionBlocks(items) {
  return items.map((it, i) => ({
    k: "question",
    n: i + 1,
    text: it.prompt,
    choices: it.choices ? it.choices.map((c, j) => `${letters[j]}. ${c}`) : null,
    lines: it.choices ? 0 : 3
  }));
}

export function studentBlocks(a) {
  const b = header(a);
  if (a.type === "worksheet" || a.type === "quiz") {
    b.push({ k: "directions", text: a.type === "quiz" ? TEXT.dirQuiz : TEXT.dirWorksheet });
    b.push(...questionBlocks(a.items));
  } else if (a.type === "lab") {
    b.push({ k: "directions", text: TEXT.dirLab });
    b.push({ k: "h2", text: TEXT.question }, { k: "p", text: a.question });
    if (a.scenario) b.push({ k: "h2", text: TEXT.background }, { k: "p", text: a.scenario });
    b.push({ k: "h2", text: TEXT.materials }, { k: "list", ordered: false, items: a.materials });
    b.push({ k: "h2", text: TEXT.safety }, { k: "list", ordered: false, items: a.safety });
    b.push({ k: "h2", text: TEXT.procedure }, { k: "list", ordered: true, items: a.steps });
    b.push({ k: "h2", text: TEXT.dataTable }, { k: "table", columns: a.data_table.columns, rows: [], emptyRows: a.data_table.rows });
    b.push({ k: "h2", text: TEXT.analysis });
    b.push(...a.analysis.map((q, i) => ({ k: "question", n: i + 1, text: q.prompt, choices: null, lines: 3 })));
  } else if (a.type === "cer") {
    b.push({ k: "directions", text: TEXT.dirCer });
    b.push({ k: "h2", text: TEXT.scenario }, { k: "p", text: a.scenario });
    if (a.data) b.push({ k: "h2", text: TEXT.data }, { k: "table", columns: a.data.columns, rows: a.data.rows, emptyRows: 0 });
    b.push({ k: "h2", text: TEXT.question }, { k: "p", text: a.prompt });
    b.push({ k: "h2", text: TEXT.claim }, { k: "hint", text: TEXT.claimHint }, { k: "lines", n: 2 });
    b.push({ k: "h2", text: TEXT.evidence }, { k: "hint", text: TEXT.evidenceHint }, { k: "lines", n: 4 });
    b.push({ k: "h2", text: TEXT.reasoning }, { k: "hint", text: TEXT.reasoningHint }, { k: "lines", n: 4 });
  }
  return b;
}

export function teacherBlocks(a, policy = loadJson("data/mcps-policy.json")) {
  const category = policy.category_by_type?.[a.type] || "All Tasks";
  const box = [
    [TEXT.category, category],
    [TEXT.time, TEXT.minutes(a.estimated_minutes)],
    [TEXT.unit, `Grade ${a.grade}, ${a.unit}`],
    [TEXT.standard, a.standard]
  ];
  const b = [
    { k: "title", text: TEXT.keyTitle(a.title) },
    { k: "subtitle", text: `${TEXT.gradeLine(a.grade)}. ${TEXT.teacherOnly}` },
    { k: "box", rows: box, note: category === "Practice/Preparation" ? TEXT.completionNote : null }
  ];
  if (a.type === "worksheet" || a.type === "quiz") {
    b.push({ k: "h2", text: TEXT.answerKey });
    b.push(...a.items.map((it, i) => ({ k: "answer", n: i + 1, q: it.prompt, text: cap(it.answer) })));
  } else if (a.type === "lab") {
    if (a.expected_results) b.push({ k: "h2", text: TEXT.expected }, { k: "p", text: a.expected_results });
    b.push({ k: "h2", text: TEXT.answerKey });
    b.push(...a.analysis.map((q, i) => ({ k: "answer", n: i + 1, q: q.prompt, text: q.answer })));
  } else if (a.type === "cer") {
    b.push({ k: "h2", text: TEXT.sampleAnswer });
    b.push({
      k: "table",
      columns: [TEXT.part, TEXT.sampleAnswer],
      rows: [
        [TEXT.claim, a.sample.claim],
        [TEXT.evidence, a.sample.evidence],
        [TEXT.reasoning, a.sample.reasoning]
      ],
      emptyRows: 0,
      firstColBold: true,
      widths: [1, 4]
    });
  }
  if (a.rubric) {
    b.push({ k: "h2", text: TEXT.rubric });
    b.push({ k: "table", columns: [TEXT.criterion, ...a.rubric.levels], rows: a.rubric.rows.map((r) => [r.criterion, ...r.cells]), emptyRows: 0, firstColBold: true });
  }
  b.push({ k: "hint", text: TEXT.sourceNote });
  return b;
}
