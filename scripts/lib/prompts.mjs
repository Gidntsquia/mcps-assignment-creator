// Prompts for the first draft, rewrites and the critic.
// The first draft prompt is strict on purpose: the tells list and a hand-written example of
// plain teacher wording are in it, so a clean pass in round 1 is the normal case.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadTells } from "./tells.mjs";
import { schemaText, CAPS } from "./schema.mjs";
import { minutesRange } from "./policy.mjs";
import { TYPE_NAMES } from "./model.mjs";

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

export const META_FIELDS = ["type", "grade", "unit", "standard", "topic", "estimated_minutes", "grading_category"];

export function tellsList() {
  return loadTells()
    .map((t) => `- ${t.tell}: ${t.examples.map((e) => JSON.stringify(e)).join(", ")}`)
    .join("\n");
}

const RULES = `Rules for every field:
- Write like an experienced teacher typing a handout: short, flat, plain sentences a 12-year-old reads easily. Concrete nouns, real amounts, real actions.
- At most ${CAPS.sentences} sentences in any field. Word caps: question or prompt ${CAPS.question}; answer choice ${CAPS.choice}; lab step or safety rule ${CAPS.step}; rubric cell ${CAPS.rubric}; answer-key entry ${CAPS.answer}; scenario ${CAPS.scenario}. Shorter is better.
- The page template already prints the title line, the name/date/period line, the headings and the directions. So write no introduction, welcome, summary, encouragement, tip, hint, note or reminder to the student anywhere.
- Never put points, due dates, deadlines, time limits or a count of questions on the assignment.
- Ask questions directly. Do not explain or teach the answer before asking ("Evaporation is when water turns into gas. What is evaporation?" is wrong). A short setup that gives facts the student needs is fine ("A student heats 50 mL of water for 3 minutes.").
- No em dashes, no exclamation marks, no emoji, no markdown, no semicolons, no labels with colons inside a field ("Hint:", "Tip:").
- No "not just X but Y", no lists of three adjectives, no rhetorical questions, no hype, no chatty or cheerful tone, no calling students scientists or explorers.
- Rubric cells say what the work contains ("Uses two numbers from the table"), never praise ("Excellent insight").
- Each of these is an automatic rejection; none may appear anywhere, in any form:
${tellsList()}`;

const TYPE_GUIDE = {
  worksheet: `- 6 to 10 items. Mix multiple choice (4 choices) and short answer, about half each. Order them from recall to reasoning.
- For a multiple choice item, "answer" is the exact text of the correct choice. For a short answer item, leave out "choices" and give a model answer.
- word_bank is optional: 4 to 8 single science terms the items use.`,
  quiz: `- 8 to 12 items. Mostly multiple choice (4 choices), plus 2 or 3 short answer items at the end.
- For a multiple choice item, "answer" is the exact text of the correct choice. For a short answer item, leave out "choices" and give a model answer.
- rubric: 1 or 2 rows for scoring the short answer items, 4 levels each, highest first (Score 4 to Score 1).`,
  lab: `- One investigation that fits one class period with common middle school materials. "question" is the testable investigation question.
- scenario is optional: up to ${CAPS.scenario} words of plain facts the student needs before starting.
- materials: short noun phrases with amounts. safety: 2 to 5 short rules that fit this lab.
- steps: 5 to 10 numbered actions, each starting with a verb, one or two actions per step. Do not number them yourself.
- data_table: column headings with units, and the number of blank rows the student fills in.
- analysis: 3 to 5 questions about the data and the science, each with a model answer.
- expected_results: what the data should show.
- rubric: 3 rows (for example Data table, Analysis answers, Procedure and safety), 4 levels each, highest first.`,
  cer: `- scenario: one short scenario (at most ${CAPS.scenario} words) giving an observation or situation. It must not state the answer or the science idea.
- data is optional but preferred: a small table (2 to 4 columns, 3 to 6 rows) of observations or numbers the student can cite as evidence. Each row has one cell per column.
- prompt: one question the student answers with a claim, evidence and reasoning.
- answer: a sample claim (one sentence), evidence (cites the scenario or data) and reasoning (the science idea that links them).
- rubric: exactly 3 rows with criterion "Claim", "Evidence", "Reasoning" in that order, 4 levels each, highest first.`
};

export function draftPrompt(request, ctx) {
  const example = readFileSync(root(`fixtures/${ctx.type}.json`), "utf8");
  const [lo, hi] = minutesRange(ctx.type);
  return `Write one MCPS middle school science assignment as a JSON object.

Teacher's request: ${JSON.stringify(request)}
Grade: ${ctx.grade} (MCPS course: ${ctx.course})
Unit: ${ctx.unit} (topics in this unit: ${ctx.unitTopics.join(", ")})
Standard: ${ctx.standard}: ${ctx.standardTitle}
Type: ${TYPE_NAMES[ctx.type]}
Topic: ${ctx.topic}

The science must be correct for grade ${ctx.grade} and match the topic and the standard.

${RULES}

What to write for a ${TYPE_NAMES[ctx.type].toLowerCase()}:
${TYPE_GUIDE[ctx.type]}

Here is a hand-written ${TYPE_NAMES[ctx.type].toLowerCase()} on a different topic. Match its plain voice, length and shape, not its content:
${example}

Return only the JSON object, no code fence and no other text. Fields:
${schemaText(ctx.type)}

Set "type": ${JSON.stringify(ctx.type)}, "grade": ${ctx.grade}, "unit": ${JSON.stringify(ctx.unit)}, "standard": ${JSON.stringify(ctx.standard)}, "topic": ${JSON.stringify(ctx.topic)}, "grading_category": ${JSON.stringify(ctx.grading_category)}, and "estimated_minutes" to a whole number from ${lo} to ${hi} that fits the work. "title" is a short plain title (2 to 6 words) with no colon.`;
}

// Patch mode: only the flagged fields go back, and the reply is {path: newText}.
export function rewritePrompt(ctx, fields) {
  const list = fields
    .map((f) => `- ${f.path}\n  now: ${JSON.stringify(f.value)}\n  problems:\n${f.problems.map((p) => `    * ${p}`).join("\n")}`)
    .join("\n");
  return `These fields of a grade ${ctx.grade} science ${TYPE_NAMES[ctx.type].toLowerCase()} on "${ctx.topic}" were flagged. Rewrite each one so it reads like a teacher typed it, keeps the same science and meaning, and fixes every problem listed. Do not add new ideas.

${RULES}

Flagged fields:
${list}

Return only a JSON object that maps each field path above to its new text, for example {"items[2].question": "new text"}. No code fence, no other text.`;
}

// Full mode: used when the problems are about structure (missing fields, wrong counts).
export function fullRewritePrompt(ctx, assignment, problems) {
  return `This grade ${ctx.grade} science ${TYPE_NAMES[ctx.type].toLowerCase()} on "${ctx.topic}" has problems. Fix every problem listed and return the whole corrected assignment.

${RULES}

What to write for a ${TYPE_NAMES[ctx.type].toLowerCase()}:
${TYPE_GUIDE[ctx.type]}

Fields:
${schemaText(ctx.type)}

Problems:
${problems.map((p) => `- ${p}`).join("\n")}

Current assignment:
${JSON.stringify(assignment, null, 2)}

Return only the corrected JSON object, no code fence and no other text.`;
}

export function criticSystem() {
  const md = readFileSync(root(".claude/agents/ai-prose-checker.md"), "utf8");
  return md.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
}

export function criticPrompt(assignment) {
  const content = Object.fromEntries(Object.entries(assignment).filter(([k]) => !META_FIELDS.includes(k)));
  return `Fixed list of AI tells (data/ai-tells.json). It is the floor; go beyond it:
${tellsList()}

Assignment to check (grade ${assignment.grade} ${assignment.type}). Every string value is one field:
${JSON.stringify(content, null, 2)}

List every instance of AI prose as a JSON array of {"field", "quote", "tell", "fix"}. Print [] if there is none. Print only the JSON array.`;
}
