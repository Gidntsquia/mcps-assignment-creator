---
name: mcps-assignment
description: Make an MCPS (Montgomery County Public Schools) middle school science assignment from a short teacher request, such as "grade 7 lab on cell membranes". Writes a student sheet, an answer key with rubric, and Word copies. Use when a teacher asks for a science worksheet, lab, quiz or CER task for grades 6 to 8.
argument-hint: grade <6|7|8> <worksheet|lab|quiz|CER> on <topic>
allowed-tools: Bash(bash scripts/generate.sh:*), Bash(scripts/generate.sh:*), Bash(node scripts/render.mjs:*), Read
---

# MCPS science assignment

The teacher's request is: `$ARGUMENTS`

1. If the request has no grade (6, 7 or 8) or no topic, ask the teacher for it in one short question and stop.
   If it names no type, it will be a worksheet. Types are worksheet, lab, quiz and CER.
2. Pick an output folder: `out/` plus a short slug of the request, for example `out/grade-7-lab-cell-membranes`.
3. From the top of the project, run:

   ```bash
   bash scripts/generate.sh "$ARGUMENTS" out/<slug>
   ```

   It takes about half a minute to two minutes. Do not write or edit the assignment yourself: the script
   drafts it, checks every field against the word caps and the AI-tells list, runs the AI prose checker
   (`.claude/agents/ai-prose-checker.md`), and sends flagged fields back for a rewrite, up to 3 rounds.
4. Report the result plainly:
   - On success, list the files it wrote (`assignment.html`, `assignment.docx`, `answer-key.html`,
     `answer-key.docx`, `assignment.json`) with their paths. Say that the student sheet prints from the
     browser (Print, then Save as PDF), and the .docx files open in Word or Google Docs.
   - On failure, show the `failed:` line and the list of fields and tells under it, word for word.
     Do not retry more than once and do not hand-write a replacement.
5. To change wording, the teacher edits `out/<slug>/assignment.json` (or the .docx directly) and re-renders:
   `node scripts/render.mjs out/<slug>/assignment.json out/<slug>`. No AI call is needed for that.

Points, due dates and the number of questions are left off on purpose; teachers post those in Canvas or say them aloud.
