---
name: mcps-assignment
description: Make a middle school (grade 6-8) science assignment for an MCPS teacher from a short request such as "grade 7 lab on cell membranes". Writes a student sheet and an answer key with rubric as printable HTML and Word files. Use for worksheets, lab investigations, quizzes and CER (claim, evidence, reasoning) tasks.
argument-hint: "grade <6-8> <worksheet|lab|quiz|CER> on <topic> [output folder]"
allowed-tools: Bash(bash scripts/generate.sh:*), Bash(node scripts/render.mjs:*), Bash(node scripts/validate.mjs:*), Bash(node scripts/flag.mjs:*)
---

# MCPS science assignment

The teacher's request is: `$ARGUMENTS`

1. Pick an output folder: `out/<short-slug-of-the-request>` (for example `out/grade-7-lab-cell-membranes`),
   unless the teacher named a folder.
2. From the top of this project, run the driver with the teacher's request exactly as written:

   ```bash
   bash scripts/generate.sh "<the teacher's request>" "<output folder>"
   ```

   It takes about a minute. It works out the grade, MCPS unit and NGSS standard, has the AI write the fields,
   then runs the validator, the AI-tell word list and the ai-prose-checker critic, and sends flagged fields back
   for up to 3 rounds. Do not write or edit the assignment yourself; the script does all of it.
3. Report what happened, in plain words:
   - On success the script prints one line starting with `wrote` that names five files. Give the teacher those
     paths: `assignment.html` (student sheet, open and Print to make a PDF), `assignment.docx` (student sheet for
     Word or Google Docs), `answer-key.html` and `answer-key.docx` (answer key, rubric, grading category,
     estimated time, unit and standard), and `assignment.json` (the editable source).
   - On failure the script prints a line starting with `failed:` and, for leftover AI prose, a list of the fields
     and tells still flagged. Show that output to the teacher as is. No files were written.
4. To change wording: edit `assignment.json` (or the .docx directly), then re-render with
   `node scripts/render.mjs "<folder>/assignment.json" "<folder>"`. Run `node scripts/validate.mjs` and
   `node scripts/flag.mjs` on the JSON to check an edit.

The student sheet never shows points, due dates or the number of questions; the teacher gives those in Canvas
or aloud.
