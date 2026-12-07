// Turns an assignment into a list of page blocks for the student sheet and the teacher page.
// All headings, directions and labels here are fixed wording. Only the assignment's
// fields come from the AI (or from a teacher's edits).
// The HTML and .docx writers both draw from these blocks, so the two always match.

import { wordCount } from "./text.mjs";
import { categoryRule } from "./policy.mjs";
import { curriculum } from "./curriculum.mjs";
import { RUBRIC_LEVELS } from "./schema.mjs";

export const TYPE_NAMES = {
  worksheet: "Worksheet",
  lab: "Lab Investigation",
  quiz: "Quiz",
  cer: "CER Writing Task"
};

export const LETTERS = "ABCDE";

function linesFor(answer) {
  const w = wordCount(answer || "");
  if (w <= 10) return 2;
  if (w <= 25) return 3;
  return 4;
}

function questionItems(items) {
  return items.map((it) => ({
    text: it.question,
    choices: it.choices || null,
    lines: it.choices ? 0 : linesFor(it.answer)
  }));
}

// "B. Evaporation" for a choice item, the answer text otherwise.
export function answerText(it) {
  if (!it.choices) return it.answer;
  const ans = it.answer.trim();
  let i = it.choices.findIndex((c) => c.trim().toLowerCase() === ans.toLowerCase());
  if (i < 0) {
    const m = ans.match(/^([A-E])(?:[.)]|\s|$)/i);
    if (m) i = LETTERS.indexOf(m[1].toUpperCase());
  }
  return i >= 0 ? `${LETTERS[i]}. ${it.choices[i]}` : ans;
}

export function studentBlocks(a) {
  const b = [{ t: "title", text: a.title }, { t: "nameline" }];
  switch (a.type) {
    case "worksheet":
      b.push({
        t: "note",
        text: "Directions: Answer each question. For multiple choice, circle the letter of the best answer. Write short answers in complete sentences."
      });
      if (a.word_bank && a.word_bank.length) {
        b.push({ t: "wordbank", label: "Word Bank", words: a.word_bank });
      }
      b.push({ t: "questions", items: questionItems(a.items) });
      break;
    case "quiz":
      b.push({
        t: "note",
        text: "Directions: For multiple choice, circle the letter of the best answer. Answer the other questions in complete sentences."
      });
      b.push({ t: "questions", items: questionItems(a.items) });
      break;
    case "lab":
      b.push({ t: "h", text: "Question" }, { t: "p", text: a.question });
      if (a.scenario) b.push({ t: "h", text: "Background" }, { t: "p", text: a.scenario });
      b.push(
        { t: "h", text: "Hypothesis" },
        { t: "note", text: "Write what you think will happen and why." },
        { t: "lines", n: 2 },
        { t: "h", text: "Materials" },
        { t: "bullets", items: a.materials },
        { t: "h", text: "Safety" },
        { t: "bullets", items: a.safety },
        { t: "h", text: "Procedure" },
        { t: "steps", items: a.steps },
        { t: "h", text: "Data" },
        { t: "note", text: "Record your measurements in the table." },
        { t: "table", head: a.data_table.columns, rows: [], blankRows: a.data_table.rows },
        { t: "h", text: "Analysis" },
        { t: "note", text: "Answer each question in complete sentences." },
        { t: "questions", items: a.analysis.map((q) => ({ text: q.question, choices: null, lines: linesFor(q.answer) + 1 })) }
      );
      break;
    case "cer":
      b.push({
        t: "note",
        text: "Directions: Read the scenario and look at the data. Then answer the question with a claim, evidence and reasoning."
      });
      b.push({ t: "h", text: "Scenario" }, { t: "p", text: a.scenario });
      if (a.data) b.push({ t: "h", text: "Data" }, { t: "table", head: a.data.columns, rows: a.data.rows, blankRows: 0 });
      b.push(
        { t: "h", text: "Question" },
        { t: "p", text: a.prompt },
        { t: "h", text: "Claim" },
        { t: "note", text: "Answer the question in one sentence." },
        { t: "lines", n: 2 },
        { t: "h", text: "Evidence" },
        { t: "note", text: "Give facts or numbers from the scenario or the data that support your claim." },
        { t: "lines", n: 4 },
        { t: "h", text: "Reasoning" },
        { t: "note", text: "Explain how your evidence supports your claim. Use a science idea from class." },
        { t: "lines", n: 5 }
      );
      break;
  }
  return b;
}

export function teacherBlocks(a) {
  const rule = categoryRule(a.grading_category);
  const title = curriculum.ngss_titles[a.standard];
  const b = [
    { t: "title", text: `Answer Key: ${a.title}` },
    { t: "note", text: "Teacher page. Do not hand out." },
    {
      t: "box",
      rows: [
        ["Grading category:", a.grading_category],
        ["Estimated time:", `${a.estimated_minutes} minutes`],
        ["Unit:", `${a.unit} (Grade ${a.grade})`],
        ["Standard:", title ? `${a.standard}: ${title}` : a.standard],
        ["Type:", TYPE_NAMES[a.type]],
        ...(rule ? [["MCPS rule:", rule.rule]] : [])
      ]
    }
  ];
  switch (a.type) {
    case "worksheet":
    case "quiz":
      b.push({ t: "h", text: "Answer Key" }, { t: "answers", items: a.items.map(answerText) });
      break;
    case "lab":
      b.push({ t: "h", text: "Answer Key" });
      if (a.expected_results) b.push({ t: "h3", text: "Expected results" }, { t: "p", text: a.expected_results });
      b.push({ t: "h3", text: "Analysis questions" }, { t: "answers", items: a.analysis.map((q) => q.answer) });
      break;
    case "cer":
      b.push(
        { t: "h", text: "Sample Answer" },
        { t: "h3", text: "Claim" },
        { t: "p", text: a.answer.claim },
        { t: "h3", text: "Evidence" },
        { t: "p", text: a.answer.evidence },
        { t: "h3", text: "Reasoning" },
        { t: "p", text: a.answer.reasoning }
      );
      break;
  }
  if (a.rubric) {
    const head = ["Criterion"];
    for (let s = RUBRIC_LEVELS; s >= 1; s--) head.push(`Score ${s}`);
    b.push({ t: "h", text: "Rubric" }, { t: "rubric", head, rows: a.rubric.map((r) => [r.criterion, ...r.levels]) });
  }
  return b;
}
