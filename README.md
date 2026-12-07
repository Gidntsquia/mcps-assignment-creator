# MCPS science assignment creator

A Claude Code skill, `/mcps-assignment`, that turns a short request from a Montgomery County
Public Schools (MCPS) middle school science teacher into a finished assignment:

```
/mcps-assignment grade 7 lab on cell membranes
```

It makes four kinds of assignment for grades 6 to 8: worksheet / practice, lab
investigation, quiz / assessment, and CER (claim, evidence, reasoning) writing task.
For each one it writes:

| File | What it is |
| --- | --- |
| `assignment.html` | Student sheet. Open it in a browser and use Print to make a PDF. |
| `assignment.docx` | The same student sheet for Word or Google Docs. |
| `answer-key.html` | Teacher page: grading category, estimated time, unit, NGSS standard, answer key, rubric. |
| `answer-key.docx` | The same teacher page for Word or Google Docs. |
| `assignment.json` | Every field. Edit it and re-render with no AI call. |

The student sheet has no points, due date or question count. Teachers give those in Canvas
or aloud.

## Plain wording, not AI prose

Students spot AI writing by eye and lose interest. So:

- The AI fills short fields only (questions, choices, steps, answers, rubric cells). Headings,
  directions and the name/date/period line are fixed template text.
- Every field has a word cap (question 45 words, answer choice 20, lab step 30, rubric cell 25,
  answer-key entry 40, scenario 40, at most 3 sentences). `scripts/validate.mjs` enforces them.
- `scripts/flag.mjs` checks every field against the 48 AI tells in `data/ai-tells.json`
  (words such as "delve" and "fascinating", openers such as "Let's" and "Imagine", em dashes,
  exclamation marks, emoji, "not just X but Y", and more).
- A harsh critic agent, `.claude/agents/ai-prose-checker.md`, reads every field and lists each
  instance of AI prose with the field, the quoted words and the tell.
- Flagged fields go back to the AI for a rewrite. After 3 rounds that are still flagged, the
  driver writes nothing and prints `failed: AI prose remained after 3 rounds` with the list.
  The first draft prompt carries the tells list and a hand-written example, so a clean first
  round is the normal case.

## MCPS data, with sources

- `data/mcps-policy.json`: grading rules (Regulation IKA-RA, the 2025-2026 and 2026-2027
  grading changes) and homework rules (Regulation IKB-RA). Each rule has a
  montgomeryschoolsmd.org source URL and the date it was looked up. No MCPS page found gives a
  per-night homework minute limit for middle school, so none is recorded; the estimated time
  on the teacher page is the AI's estimate kept within a range per assignment type.
- `data/curriculum.json`: the MCPS grade 6 (Earth science), grade 7 (life science) and grade 8
  (physical science) units, their topics and NGSS performance expectations, from the MCPS
  middle school science page.
- Worksheets go in the Practice/Preparation grading category; labs, quizzes and CER tasks go
  in All Tasks.

## Install

Needs Node 24 and [Claude Code](https://claude.com/claude-code), logged in with your Claude
subscription. No API key.

```bash
git clone https://github.com/Gidntsquia/mcps-assignment-creator.git
cd mcps-assignment-creator
npm install   # no dependencies; sets up npm test
```

## Run

In Claude Code, from this folder:

```
/mcps-assignment grade 6 worksheet on the water cycle
/mcps-assignment grade 8 CER on why the Moon has phases
/mcps-assignment grade 7 quiz on natural selection
```

Or from a shell, without the skill:

```bash
bash scripts/generate.sh "grade 7 lab on cell membranes" out/cell-lab
```

Edit and re-render by hand (no AI call):

```bash
node scripts/validate.mjs out/cell-lab/assignment.json
node scripts/flag.mjs out/cell-lab/assignment.json
node scripts/render.mjs out/cell-lab/assignment.json out/cell-lab
```

## Tests

```bash
npm test
```

The tests make no AI call and use no network. Two environment variables replace the AI:
`MCPS_GENERATE_CMD` (every writing call: prompt on stdin, assignment JSON on stdout) and
`MCPS_CRITIC_CMD` (the critic: prints a JSON array of findings, `[]` meaning clean):

```bash
MCPS_GENERATE_CMD='cat fixtures/lab.json' MCPS_CRITIC_CMD='echo []' \
  bash scripts/generate.sh "grade 7 lab on cell membranes" out/ok
```

`fixtures/` holds one hand-written assignment of each type.

## Gemini

While testing, the AI is Claude through the `claude` command-line tool, on the user's own
subscription. MCPS gives teachers Gemini, so the end product should use Gemini on the
teacher's account. Every AI call goes through one adapter, `scripts/lib/ai.mjs`. The Gemini
adapter is not built: fill in `ADAPTERS.gemini` there (take a prompt and a system prompt,
return the reply text) and run with `MCPS_AI=gemini`. Nothing else needs to change.

## Layout

```
.claude/skills/mcps-assignment/SKILL.md   the skill
.claude/agents/ai-prose-checker.md        the critic agent
scripts/generate.sh                       the driver (calls scripts/generate.mjs)
scripts/validate.mjs                      schema and word caps
scripts/flag.mjs                          word-list flagger
scripts/render.mjs                        JSON to HTML and .docx
scripts/lib/                              shared code (adapter, prompts, schema, renderers)
data/                                     tells list, MCPS policy, MCPS curriculum
fixtures/                                 one hand-written assignment per type
test/                                     node --test suite
```
