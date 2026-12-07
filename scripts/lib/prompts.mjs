// Prompts for the writer (first draft and rewrites) and the critic.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, CAPS, MAX_SENTENCES, loadJson } from "./schema.mjs";

const TYPE_NAMES = { worksheet: "worksheet / practice", lab: "lab investigation", quiz: "quiz / assessment", cer: "CER (claim, evidence, reasoning) writing task" };

function tellsText() {
  const tells = loadJson("data/ai-tells.json");
  return tells.map((t) => `- ${t.label} (${t.tell}; instead: ${t.plain})`).join("\n");
}

const SHAPES = {
  worksheet: `"items": 6 to 10 questions. Each is {"prompt", "answer"} for a short written answer, or {"prompt", "choices", "answer"} for multiple choice (3 or 4 choices, no letters in the choice text; "answer" starts with the exact text of the correct choice). Mix both kinds; at least half short written answers. Order from recall to applying the idea.`,
  quiz: `"items": 6 to 10 questions, as for a worksheet, mostly multiple choice with at least 2 short written answers. "rubric": {"levels": [2 to 4 short level names], "rows": [{"criterion", "cells": [one cell per level]}]} for grading the short written answers.`,
  lab: `"question": the testable question. "scenario" (optional): one or two plain facts students need, up to ${CAPS.scenario} words. "materials": list of items a middle school classroom has. "safety": 2 to 4 rules. "steps": 5 to 10 numbered steps, each starting with a verb. "data_table": {"columns": [2 to 5 column headings with units], "rows": number of empty rows}. "analysis": 3 to 5 {"prompt", "answer"} questions that use the data and the science idea. "expected_results": what the class should see. "rubric": {"levels", "rows": [{"criterion", "cells"}]} with 3 rows.`,
  cer: `"scenario": one short situation with the facts or observations, up to ${CAPS.scenario} words, no hook. "data" (optional but usually wanted): {"columns": [...], "rows": [[...], ...]} a small table of observations students use as evidence. "prompt": the one question students answer with a claim. "sample": {"claim", "evidence", "reasoning"} a model student answer for the teacher. "rubric": {"levels": [3 or 4 level names], "rows": exactly 3 rows with "criterion" "Claim", "Evidence", "Reasoning", each with one cell per level}.`
};

export function writerSystem() {
  return [
    "You write the fields of middle school science assignments for Montgomery County Public Schools (MCPS) teachers.",
    "You write like an experienced science teacher typing a handout: short, flat, specific sentences. No warmth, no hype, no framing.",
    "Reply with only one JSON object. No markdown fences, no comments, no text before or after it."
  ].join(" ");
}

export function draftPrompt(ctx) {
  const example = readFileSync(join(ROOT, "fixtures", `${ctx.type}.json`), "utf8");
  return `Write a grade ${ctx.grade} science ${TYPE_NAMES[ctx.type]} on: ${ctx.topic}

MCPS context:
- Course unit: "${ctx.unit}" (unit topics: ${ctx.unitTopics.join("; ")})
- NGSS standard: ${ctx.standard} (${ctx.standardText})
- Teacher's request: "${ctx.request}"

Return this JSON object:
- "type": "${ctx.type}"
- "title": a plain name for the assignment, at most ${CAPS.title} words, no colon, no subtitle, no pun.
- "grade": "${ctx.grade}", "unit": "${ctx.unit}", "standard": "${ctx.standard}" (copy these exactly)
- "estimated_minutes": whole number of minutes a typical grade ${ctx.grade} student needs.
- ${SHAPES[ctx.type]}

Here is an example of the exact shape and of the voice wanted. It is about a different topic. Copy its plain voice and its structure, not its content:
${example}

Hard limits (a validator rejects the reply otherwise):
- question or prompt: ${CAPS.question} words; answer choice: ${CAPS.choice}; lab step: ${CAPS.step}; rubric cell: ${CAPS.rubric}; answer-key entry (answers, sample claim/evidence/reasoning, expected_results): ${CAPS.key}; scenario: ${CAPS.scenario}; material, safety rule or data cell: ${CAPS.list}; table column or rubric criterion: ${CAPS.label}; rubric level name: ${CAPS.level}.
- At most ${MAX_SENTENCES} sentences in any field. Most fields should be one sentence.
- No other keys than the ones above.

Leave out entirely:
- Points, due dates, deadlines, the number of questions, time limits. The teacher gives those in Canvas or aloud.
- Directions, headings, name/date lines. The template already has them.
- Any introduction, summary, encouragement, "fun fact", or sentence about why the topic matters.

Do not use any of these AI tells anywhere. A checker rejects the assignment if even one appears:
${tellsText()}
Also avoid: "various", "a variety of", "in order to", "different types of", rhetorical questions, metaphors (adventure, superhero, detective, magic, "the cell's gatekeeper"), semicolons, colons inside sentences, the word "key" as an adjective, and any question that explains itself before asking.

Plain teacher wording, for comparison:
- Write "What does the cell membrane do?" not "Have you ever wondered how cells decide what gets in?"
- Write "Find the mass of each egg and record it." not "Carefully measure and record the mass of each egg to ensure accurate data!"
- Write "Water moved into the egg, so it gained mass." not "This fascinating result showcases the crucial role of osmosis."
- Rubric cell: "Uses numbers from the data table." not "Demonstrates a thorough and insightful use of evidence."

The science must be correct and at a grade ${ctx.grade} reading level. Use everyday objects and places students know (a school, a kitchen, a Montgomery County park) when a setting helps.`;
}

// Rewrite only the flagged string fields. Reply: {"<field path>": "<new text>", ...}
export function rewritePrompt(ctx, flagged) {
  const blocks = flagged
    .map((f) => `${f.path}\n  current: ${JSON.stringify(f.text)}\n  problems:\n${f.problems.map((p) => `  - ${p}`).join("\n")}`)
    .join("\n\n");
  return `A grade ${ctx.grade} science ${TYPE_NAMES[ctx.type]} on "${ctx.topic}" has fields that a checker flagged. Rewrite only these fields so they read like a teacher typed them: short, flat, specific. Keep the science and the meaning. Do not add framing, praise, hooks or summaries.

${blocks}

Rules for the new text:
- Stay under the word cap named in the problem, and at most ${MAX_SENTENCES} sentences.
- None of these words or patterns: ${loadJson("data/ai-tells.json").map((t) => t.label).join(", ")}.
- No exclamation marks, dashes used as pauses, emoji, markdown or semicolons.
- If a field is an answer to a multiple choice item, it must still start with the exact text of the correct choice.

Reply with only a JSON object that maps each field path above to its new text, for example {"items[2].prompt": "What does the cell membrane do?"}.`;
}

// Used when the reply was not usable JSON or broke the shape: ask for the whole object again.
export function repairPrompt(ctx, lastReply, problems) {
  return `${draftPrompt(ctx)}

Your last reply could not be used. Problems:
${problems.map((p) => `- ${p}`).join("\n")}

Last reply:
${String(lastReply).slice(0, 12000)}

Reply with the corrected, complete JSON object only.`;
}

export function criticSystem() {
  const raw = readFileSync(join(ROOT, ".claude", "agents", "ai-prose-checker.md"), "utf8");
  const body = raw.replace(/^---[\s\S]*?\n---\s*\n/, "");
  const list = loadJson("data/ai-tells.json")
    .map((t) => `- ${t.label}: ${t.tell}`)
    .join("\n");
  return `${body}\n\n## The fixed list (data/ai-tells.json)\n${list}\n`;
}

export function criticPrompt(ctx, fields) {
  return `Assignment: grade ${ctx.grade} science ${TYPE_NAMES[ctx.type]} on "${ctx.topic}".
These are all the AI-written fields, one per line as path: text. Fixed template wording (headings, directions) is not shown and is not part of this review.

${fields.map((f) => `${f.path}: ${f.text}`).join("\n")}

List every instance of AI prose as a JSON array of {"field", "quote", "tell"}. Reply [] if there is none. Reply with the JSON array only.`;
}
