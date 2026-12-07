# MCPS Assignment Creator

A Claude Code skill, `/mcps-assignment`, that turns a short request from a Montgomery County Public Schools (MCPS)
middle school science teacher into a finished assignment:

```
/mcps-assignment grade 7 lab on cell membranes
```

It writes five files:

| File | What it is |
| --- | --- |
| `assignment.html` | Student sheet. Open it in a browser and Print (or Save as PDF). Letter size, black on white. |
| `assignment.docx` | The same student sheet for Word or Google Docs (File > Open > Upload). |
| `answer-key.html` | Teacher page: grading category, estimated time, unit, NGSS standard, answer key and rubric. |
| `answer-key.docx` | The same teacher page as a Word file. |
| `assignment.json` | The editable source of every AI-written field. |

Four kinds of assignment: worksheet / practice, lab investigation, quiz / assessment, and CER (claim, evidence,
reasoning) writing task. Grades 6, 7 and 8, science only.

## Why it is built this way

Students spot AI-written text and lose interest. So the AI writes short fields only (questions, choices, steps,
answers, rubric cells), with word caps. Headings, directions and the name/date/period line are fixed plain text
in the templates. Every draft then goes through three checks:

1. `scripts/validate.mjs`: the JSON shape and the word caps (question 45 words, answer choice 20, lab step 30,
   rubric cell 25, answer-key entry 40, scenario 40, at most 3 sentences in any field).
2. `scripts/flag.mjs`: the fixed list of AI tells in `data/ai-tells.json` (words like "delve" and "fascinating",
   openers like "Let's" and "Imagine", em dashes, emoji, exclamation marks, "not just X but Y" and more).
3. The `ai-prose-checker` agent (`.claude/agents/ai-prose-checker.md`): a harsh critic that knows the tells and
   goes past the word list to tone, framing and padding. It quotes every instance it finds.

Flagged fields, and only those, go back to the AI with the findings for a rewrite. After 3 rounds with prose
still flagged, the run stops, writes no files, and prints `failed: AI prose remained after 3 rounds` with the
fields still flagged. The first-draft prompt carries the full tells list and examples of plain teacher wording,
so a clean first round is the normal case.

Points, due dates and question counts are left off on purpose: teachers give those in Canvas or aloud.

## Install

Needs Node 24 and the [Claude Code](https://claude.com/claude-code) command-line tool signed in to your Claude
subscription (`claude` on your PATH). No API key is used anywhere.

```bash
git clone https://github.com/Gidntsquia/mcps-assignment-creator.git
cd mcps-assignment-creator
npm install    # no dependencies; sets up npm test
npm test       # runs offline, no AI call
```

## Run

In Claude Code, from this folder:

```
/mcps-assignment grade 6 worksheet on the water cycle
/mcps-assignment grade 8 CER on why the Moon has phases
/mcps-assignment grade 7 quiz on natural selection
```

Or without the skill, straight from a shell:

```bash
bash scripts/generate.sh "grade 7 lab on cell membranes" out/cell-lab
```

Set `MCPS_CLAUDE_MODEL=sonnet` (or another model name) to choose the model; unset uses your account default.

## Edit an assignment

Everything is editable. Change any wording in `assignment.json`, then rebuild the pages with no AI call:

```bash
node scripts/validate.mjs out/cell-lab/assignment.json   # shape and word caps
node scripts/flag.mjs out/cell-lab/assignment.json       # AI tells
node scripts/render.mjs out/cell-lab/assignment.json out/cell-lab
```

The .docx files can also be edited directly in Word or Google Docs.

## MCPS data

- `data/mcps-policy.json`: grading and homework rules, each with the montgomeryschoolsmd.org page it came from
  and the date it was read. Sources: the 2025-2026 Regulation IKA-RA revisions summary and secondary grading
  FAQ (grading categories, the 50% rule, reassessment, deadlines), Regulation IKB-RA and Policy IKB (homework).
  The grading category on the teacher page comes from this file: worksheets are Practice/Preparation; labs,
  quizzes and CER tasks are All Tasks. No MCPS page found sets a minute limit for middle school homework, so the
  file records none and none is invented.
- `data/curriculum.json`: the grade 6, 7 and 8 units, topics and NGSS performance expectations from the MCPS
  middle school science curriculum page.

## Gemini (for MCPS staff)

MCPS gives staff Google Gemini, not Claude, so the version teachers use would run on Gemini under the teacher's
own account. All AI calls go through one adapter, `scripts/lib/ai.mjs`. It has a documented `gemini` slot
(`MCPS_AI_PROVIDER=gemini`) that is not built yet: add a function there that sends the prompt to Gemini (for
example with the Gemini CLI, `gemini -p`) and returns the reply text. Nothing else changes.

## Tests

`npm test` uses Node's built-in test runner and never calls an AI or the network. Two environment variables
replace the AI for testing the driver:

- `MCPS_GENERATE_CMD`: replaces every writing call (prompt on stdin, assignment JSON on stdout).
- `MCPS_CRITIC_CMD`: replaces the critic (prompt on stdin, a JSON array of findings on stdout; `[]` is clean).

```bash
MCPS_GENERATE_CMD='cat fixtures/lab.json' MCPS_CRITIC_CMD='echo []' bash scripts/generate.sh "grade 7 lab on cell membranes" out/ok
```

`fixtures/` holds one hand-written assignment of each type.
