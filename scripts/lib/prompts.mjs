// Prompts for the writing calls and the critic.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CAPS, MAX_SENTENCES } from './schema.mjs';

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

export function tellsList() {
  return JSON.parse(readFileSync(root('data/ai-tells.json'), 'utf8'))
    .map((t) => t.match)
    .join(' | ');
}

function example(type) {
  return readFileSync(root(`fixtures/${type}.json`), 'utf8');
}

const SHAPES = {
  worksheet: `{"type":"worksheet","title":"...","grade":"6|7|8","unit":"...","topic":"...","ngss":"MS-XX0-0",
 "questions":[{"prompt":"...","choices":["...","...","...","..."],"answer":"exact text of the right choice"},
              {"prompt":"...","answer":"..."}]}
 6 to 10 questions. Mix multiple choice (3 or 4 choices, "answer" copies the right choice word for word) and short written answers (no "choices" key).`,
  quiz: `{"type":"quiz","title":"...","grade":"...","unit":"...","topic":"...","ngss":"...",
 "questions":[ ...same item shape as a worksheet... ],
 "rubric":[{"criterion":"Question N","levels":["level 4 text","level 3 text","level 2 text","level 1 text"]}]}
 6 to 10 questions, mostly multiple choice, at least one written-answer question. One rubric row per written-answer question.`,
  lab: `{"type":"lab","title":"...","grade":"...","unit":"...","topic":"...","ngss":"...",
 "scenario":"optional, at most ${CAPS.scenario} words, plain facts the student needs",
 "question":"the testable lab question",
 "materials":["..."], "safety":["..."], "procedure":["one step", "..."],
 "data_table":{"columns":["..."],"rows":4},
 "analysis":[{"prompt":"...","answer":"..."}],
 "rubric":[{"criterion":"...","levels":["4","3","2","1"]}]}
 Classroom-safe materials a middle school has. 5 to 10 procedure steps, 3 to 5 analysis questions, 2 or 3 rubric rows.
 data_table is empty on the sheet: give column headings with units and a row count only.`,
  cer: `{"type":"cer","title":"...","grade":"...","unit":"...","topic":"...","ngss":"...",
 "scenario":"at most ${CAPS.scenario} words: what was observed or measured",
 "data":{"columns":["..."],"rows":[["...","..."]]},
 "prompt":"the question the claim answers",
 "sample":{"claim":"...","evidence":"...","reasoning":"..."},
 "rubric":[{"criterion":"Claim","levels":["4","3","2","1"]},{"criterion":"Evidence","levels":[...]},{"criterion":"Reasoning","levels":[...]}]}
 Give a small data table (2 to 6 rows) with real numbers or observations the student cites as evidence. Make the data fit real science.`,
};

const RULES = `WORD LIMITS (hard, a script rejects the draft if any is over):
- question or prompt: ${CAPS.prompt} words; answer choice: ${CAPS.choice}; lab procedure step: ${CAPS.step}
- rubric cell: ${CAPS.rubric}; answer-key entry: ${CAPS.answer}; scenario: ${CAPS.scenario}; title: ${CAPS.title}
- material: ${CAPS.material}; safety rule: ${CAPS.safety}; table column heading: ${CAPS.column}; table cell: ${CAPS.cell}; rubric criterion: ${CAPS.label}
- at most ${MAX_SENTENCES} sentences in any field. Shorter is better. Most questions should be one sentence.

VOICE: write like a middle school science teacher typing a handout. Short, flat, direct sentences.
Plain words a 12 year old knows plus the science terms from the unit. No warm-up, no wrap-up.
Good: "What gas do plants take in for photosynthesis?"  "A puddle dries up by the afternoon. Where did the water go?"
Good: "Record the mass of each slice in the data table."  "Wear goggles."  "Uses numbers from the table for all three cups."
Bad: "Let's explore the fascinating journey of a water droplet!"  "Imagine you are a scientist..."
Bad: "Photosynthesis is a vital process. It happens in chloroplasts. Where does photosynthesis happen?" (explains itself before asking)
Bad: "Demonstrates a thorough, insightful, and comprehensive understanding." (stock rubric words, rule of three)

NEVER USE:
- any introduction, overview, summary, encouragement or "why this matters" sentence in any field
- these words and phrases (a script rejects the draft if any appears): ${'{TELLS}'}
- em dashes or double hyphens, exclamation marks, emoji, markdown (no ** or bullets inside fields)
- "not just X but Y", "not only X but also Y", three adjectives in a row, "from X to Y" sweeps
- openers like "Let's", "Imagine", "Have you ever wondered", "Did you know"; closers like "In conclusion", "Remember,"
- words that tell the student how to feel (fun, cool, exciting, interesting, surprising)
- points, due dates, deadlines, time limits or a count of questions (the teacher gives those in Canvas or aloud)
- extra keys: only the keys in the shape below are allowed`;

export function draftPrompt(ctx) {
  const system = `You write middle school science assignments for Montgomery County Public Schools (MCPS) teachers.
You output one JSON object and nothing else: no code fences, no notes before or after.
The page template adds the title line, name/date/period line, directions and section labels. You fill fields only.

${RULES.replace('{TELLS}', tellsList())}`;
  const user = `Teacher request: ${ctx.request}

Grade: ${ctx.grade}
Assignment type: ${ctx.type}
Topic: ${ctx.topic}
MCPS unit: ${ctx.unit} (grade ${ctx.grade}, unit ${ctx.unitNumber}). Unit topics: ${ctx.unitTopics.join(', ')}
NGSS code: pick the one code from this unit's list that fits the topic best: ${ctx.ngssChoices.join(', ')}

JSON shape for a ${ctx.type}:
${SHAPES[ctx.type]}

Here is a finished ${ctx.type} in the right voice and format, on a different request. Match its voice and length, not its content:
${example(ctx.type)}

Write the ${ctx.type} for the teacher request now. Output only the JSON object.`;
  return { system, user };
}

export function fieldRewritePrompt(ctx, assignment, fields, problems) {
  const system = `You fix flagged fields in a middle school science assignment for an MCPS teacher.
You output one JSON object and nothing else: keys are field paths, values are the new text.

${RULES.replace('{TELLS}', tellsList())}`;
  const user = `Assignment: grade ${ctx.grade} ${ctx.type} titled "${assignment.title}" on ${ctx.topic} (MCPS unit: ${ctx.unit}).

These fields were flagged:
${JSON.stringify(fields, null, 2)}

What is wrong with them:
${problems.map((p) => `- ${p}`).join('\n')}

Rewrite each flagged field so none of the problems remain and no new ones appear. Keep the science and the meaning.
Write in a plain teacher voice, shorter than before. If you change an answer choice that is the right answer, also return that question's "answer" with the same new text.
Output only a JSON object like {"questions[2].prompt": "new text", "rubric[0].levels[1]": "new text"}.`;
  return { system, user };
}

export function fullRewritePrompt(ctx, raw, problems) {
  const { system, user } = draftPrompt(ctx);
  return {
    system,
    user: `${user}

Your last draft had these problems:
${problems.map((p) => `- ${p}`).join('\n')}

Last draft:
${typeof raw === 'string' ? raw.slice(0, 20000) : JSON.stringify(raw, null, 2)}

Write the whole assignment again with every problem fixed. Output only the JSON object.`,
  };
}

export function criticPrompt(assignment) {
  const agent = readFileSync(root('.claude/agents/ai-prose-checker.md'), 'utf8').replace(/^---[\s\S]*?\n---\n/, '');
  const user = `The fixed word list (data/ai-tells.json), as a floor: ${tellsList()}

The assignment to check:
${JSON.stringify(assignment, null, 2)}

List every instance of AI prose as the JSON array described. Print [] if there is none.`;
  return { system: agent.trim(), user };
}
