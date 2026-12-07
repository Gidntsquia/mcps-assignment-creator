---
name: mcps-assignment
description: Make an MCPS (Montgomery County Public Schools) middle school science assignment from a short teacher request, such as "grade 7 lab on cell membranes". Writes a printable student sheet, a Word file, and a teacher answer key with rubric. Use for worksheets, lab investigations, quizzes and CER writing tasks for grades 6 to 8.
argument-hint: grade <6-8> <worksheet|lab|quiz|CER> on <topic>
allowed-tools: Bash(bash scripts/generate.sh *), Bash(node scripts/render.mjs *), Bash(node scripts/validate.mjs *), Bash(node scripts/flag.mjs *)
---

# MCPS science assignment

The teacher's request is: `$ARGUMENTS`

## What to do

1. Pick an output folder under `out/` named after the request, lowercase with hyphens, for
   example `out/grade-7-lab-cell-membranes`.
2. Run the driver from the top of the project, with the request exactly as the teacher wrote it:

   ```bash
   bash scripts/generate.sh "$ARGUMENTS" out/<folder>
   ```

   It takes one to a few minutes. It works out the grade, unit, NGSS standard and type from
   `data/curriculum.json`, asks the AI for the fields, then checks them with the validator,
   the word-list flagger and the AI prose checker agent (`.claude/agents/ai-prose-checker.md`),
   sending flagged fields back for a rewrite, at most 3 rounds.
3. Report the result to the teacher in plain words:
   - **Success** (exit 0, last line starts with `wrote`): list the files.
     `assignment.html` is the student sheet (open it and use Print to make a PDF),
     `assignment.docx` is the same sheet for Word or Google Docs,
     `answer-key.html` and `answer-key.docx` are the teacher page with the answer key,
     rubric, grading category, estimated time, unit and standard, and
     `assignment.json` holds every field.
   - **Failure** (non-zero exit, a line starting with `failed:`): show the `failed:` line and
     the list under it, word for word. No files were written. Do not write the assignment
     yourself instead.

## Rules

- Do not write or reword assignment content yourself. The script is the only writer, so every
  word passes the same checks.
- Do not add points, due dates or a question count; the teacher gives those in Canvas or aloud.
- If the request is not grade 6, 7 or 8 science, say that this skill only covers MCPS middle
  school science and stop.

## Edits

Everything is editable. To change wording, edit `out/<folder>/assignment.json` (or ask for the
change and edit it there), then re-render with no AI call:

```bash
node scripts/validate.mjs out/<folder>/assignment.json
node scripts/flag.mjs out/<folder>/assignment.json
node scripts/render.mjs out/<folder>/assignment.json out/<folder>
```

The .docx files can also be edited directly in Word or Google Docs.
