// Builds the student sheet and teacher page as a list of blocks. render-html.mjs and
// render-docx.mjs turn the same blocks into HTML and Word.
import { FIXED } from './fixed-text.mjs';
import { gradingCategory, estimateMinutes, unitLabel, policyNotes, loadPolicy, loadCurriculum } from './policy.mjs';

const H = FIXED.headings;
const LETTERS = 'ABCDE';

function questionItems(questions, openLines) {
  return questions.map((q) => ({
    text: q.prompt,
    choices: q.choices ? q.choices.map((c, i) => `${LETTERS[i]}. ${c}`) : null,
    lines: q.choices ? 0 : openLines,
  }));
}

export function studentBlocks(a) {
  const b = [{ t: 'title', text: a.title }, { t: 'nameline' }];
  b.push({ t: 'h', text: H.directions }, { t: 'p', text: FIXED.directions[a.type] });
  if (a.type === 'worksheet' || a.type === 'quiz') {
    b.push({ t: 'h', text: H.questions }, { t: 'ol', items: questionItems(a.questions, a.type === 'quiz' ? 4 : 3) });
  } else if (a.type === 'lab') {
    if (a.scenario) b.push({ t: 'h', text: H.background }, { t: 'p', text: a.scenario });
    b.push({ t: 'h', text: H.question }, { t: 'p', text: a.question });
    b.push({ t: 'h', text: H.materials }, { t: 'ul', items: a.materials });
    b.push({ t: 'h', text: H.safety }, { t: 'ul', items: a.safety });
    b.push({ t: 'h', text: H.procedure }, { t: 'ol', items: a.procedure.map((s) => ({ text: s, lines: 0 })) });
    b.push({
      t: 'h',
      text: H.dataTable,
    }, { t: 'table', head: a.data_table.columns, rows: Array.from({ length: a.data_table.rows }, () => a.data_table.columns.map(() => '')), blank: true });
    b.push({ t: 'h', text: H.analysis }, { t: 'ol', items: a.analysis.map((q) => ({ text: q.prompt, lines: 4 })) });
  } else if (a.type === 'cer') {
    b.push({ t: 'h', text: H.scenario }, { t: 'p', text: a.scenario });
    if (a.data) b.push({ t: 'h', text: H.data }, { t: 'table', head: a.data.columns, rows: a.data.rows });
    b.push({ t: 'h', text: H.prompt }, { t: 'p', text: a.prompt, strong: true });
    b.push({ t: 'h', text: H.claim }, { t: 'hint', text: FIXED.claimHint }, { t: 'lines', n: 3 });
    b.push({ t: 'h', text: H.evidence }, { t: 'hint', text: FIXED.evidenceHint }, { t: 'lines', n: 6 });
    b.push({ t: 'h', text: H.reasoning }, { t: 'hint', text: FIXED.reasoningHint }, { t: 'lines', n: 6 });
  }
  return b;
}

function rubricTable(rubric) {
  return {
    t: 'table',
    head: [FIXED.criterionHeader, FIXED.levelHeader(4), FIXED.levelHeader(3), FIXED.levelHeader(2), FIXED.levelHeader(1)],
    rows: rubric.map((r) => [r.criterion, ...r.levels]),
    firstColBold: true,
  };
}

function answerText(q) {
  if (!q.choices) return q.answer;
  const i = q.choices.findIndex((c) => c.trim().toLowerCase() === q.answer.trim().toLowerCase());
  return i >= 0 ? `${LETTERS[i]}. ${q.choices[i]}` : q.answer;
}

export function teacherBlocks(a, policy = loadPolicy(), curriculum = loadCurriculum()) {
  const b = [{ t: 'title', text: FIXED.teacherTitlePrefix + a.title }, { t: 'hint', text: FIXED.teacherOnly }];
  b.push({
    t: 'box',
    rows: [
      [FIXED.box.category, gradingCategory(a.type, policy)],
      [FIXED.box.time, FIXED.minutes(estimateMinutes(a, policy))],
      [FIXED.box.unit, unitLabel(a, curriculum)],
      [FIXED.box.standard, a.ngss],
    ],
  });
  if (a.type === 'worksheet' || a.type === 'quiz') {
    b.push({ t: 'h', text: H.answerKey }, { t: 'ol', items: a.questions.map((q) => ({ text: answerText(q), lines: 0 })) });
    if (a.type === 'quiz') b.push({ t: 'h', text: H.rubricWritten }, rubricTable(a.rubric));
  } else if (a.type === 'lab') {
    b.push({ t: 'h', text: `${H.answerKey}: ${H.analysis}` }, { t: 'ol', items: a.analysis.map((q) => ({ text: q.answer, lines: 0 })) });
    b.push({ t: 'h', text: H.rubric }, rubricTable(a.rubric));
  } else if (a.type === 'cer') {
    b.push(
      { t: 'h', text: H.sample },
      { t: 'kv', label: H.claim, text: a.sample.claim },
      { t: 'kv', label: H.evidence, text: a.sample.evidence },
      { t: 'kv', label: H.reasoning, text: a.sample.reasoning },
    );
    b.push({ t: 'h', text: H.rubric }, rubricTable(a.rubric));
  }
  const notes = policyNotes(a.type, policy);
  if (notes.length) {
    b.push({ t: 'h2', text: H.policy }, { t: 'notes', items: notes.map((r) => ({ text: r.rule, source: r.source_url, retrieved: r.retrieved })) });
  }
  return b;
}
