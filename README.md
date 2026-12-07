# MCPS assignment creator

A Claude Code skill that writes middle school science assignments for Montgomery County Public Schools (MCPS)
teachers. You type a short request and get a student sheet and a teacher answer key, as printable pages and
Word files.

```
/mcps-assignment grade 7 lab on cell membranes
```

It makes four kinds of assignment for grades 6, 7 and 8: worksheet / practice, lab investigation,
quiz / assessment, and CER (claim, evidence, reasoning) task.

## What you get

In `out/<name>/`:

| File | What it is |
| --- | --- |
| `assignment.html` | Student sheet. Open it in a browser and Print (Save as PDF for a PDF). |
| `assignment.docx` | Student sheet as a Word file. Opens in Word and Google Docs. |
| `answer-key.html` | Teacher page: grading category, estimated time, unit, NGSS standard, answer key, rubric. |
| `answer-key.docx` | Teacher page as a Word file. |
| `assignment.json` | The fields the AI wrote. Edit and re-render to change anything. |

The student sheet has a title, a name/date/period line, the items and room to write. It has no points, due
date or question count: post those in Canvas or say them aloud.

## How it keeps AI prose out

Students can spot AI writing, and it makes them care less about the work. So:

- The AI fills short fields only (questions, choices, steps, answers, rubric cells). Headings, directions and
  labels are fixed text in `scripts/lib/fixed-text.mjs`.
- Every field has a word cap (question 45 words, answer choice 20, lab step 30, rubric cell 25, answer-key
  entry 40, scenario 40) and at most 3 sentences. `scripts/validate.mjs` enforces them.
- `scripts/flag.mjs` checks every field against the 100 tells in `data/ai-tells.json` (words like "delve",
  openers like "Imagine", em dashes, emoji, "not just X but Y" and so on).
- The AI prose checker agent (`.claude/agents/ai-prose-checker.md`) reads the whole assignment and lists every
  instance of AI prose it finds, with the field, the quoted words and the tell.
- Anything flagged is sent back for a rewrite. After 3 rounds with prose still flagged, the run stops, writes
  no files and prints `failed: AI prose remained after 3 rounds` with the list.

## Install

You need Node 24 and Claude Code, signed in with your Claude subscription (`claude` on your PATH).
No API key is used anywhere.

```bash
git clone https://github.com/Gidntsquia/mcps-assignment-creator.git
cd mcps-assignment-creator
npm test          # optional: runs the offline tests, no AI call
claude            # then type: /mcps-assignment grade 6 worksheet on the water cycle
```

The skill lives in `.claude/skills/mcps-assignment/`, so Claude Code picks it up when you start it in this folder.

## Run it without the skill

```bash
bash scripts/generate.sh "grade 8 CER on why the Moon has phases" out/moon-cer
```

Other scripts:

```bash
node scripts/validate.mjs out/moon-cer/assignment.json    # word caps and schema
node scripts/flag.mjs out/moon-cer/assignment.json        # AI tells word list
node scripts/render.mjs out/moon-cer/assignment.json out/moon-cer   # re-render after you edit the JSON
```

## Editing

Everything is editable. Change `assignment.json` and run `scripts/render.mjs` again (no AI call), or edit the
.docx in Word or Google Docs.

## MCPS data

- `data/mcps-policy.json`: grading and homework rules from Regulation IKA-RA (grading and reporting), its
  2025-2026 and 2026-2027 changes, Regulation IKB-RA and Policy IKB (homework). Each rule has its
  montgomeryschoolsmd.org source and the date it was read. No MCPS page found sets a nightly homework minute
  limit for middle school, so none is recorded and estimated times are not capped.
- `data/curriculum.json`: units, topics and NGSS codes for grades 6 (Earth science), 7 (life science) and
  8 (physical science) from the MCPS middle school science curriculum page.

The grading category on the teacher page follows the MCPS categories: worksheets are Practice/Preparation;
labs, quizzes and CER tasks are All Tasks.

## Gemini

MCPS gives teachers Gemini, so the version for MCPS teachers should run on Gemini instead of Claude. All AI calls
go through one adapter, `scripts/lib/ai.mjs`. The Gemini adapter is not built yet; the note at the top of that
file says where it goes (`MCPS_AI=gemini` selects it). It should use the teacher's own Gemini sign-in, never
an API key in code.

## Tests

`npm test` runs offline. Two environment variables replace the AI:

- `MCPS_GENERATE_CMD`: replaces every writing call (prompt on stdin, assignment JSON on stdout).
- `MCPS_CRITIC_CMD`: replaces the critic (prints a JSON array of findings, `[]` for clean).

```bash
MCPS_GENERATE_CMD='cat fixtures/lab.json' MCPS_CRITIC_CMD='echo []' bash scripts/generate.sh "grade 7 lab on cell membranes" out/ok
```
