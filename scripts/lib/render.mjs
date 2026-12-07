// Writes the student sheet and teacher page, as HTML and .docx, from one assignment.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { studentBlocks, teacherBlocks } from "./model.mjs";
import { toHtml } from "./html.mjs";
import { toDocx } from "./docx.mjs";

export const OUTPUT_FILES = ["assignment.html", "assignment.docx", "answer-key.html", "answer-key.docx"];

export function renderAll(a, outdir) {
  mkdirSync(outdir, { recursive: true });
  const s = studentBlocks(a);
  const t = teacherBlocks(a);
  writeFileSync(join(outdir, "assignment.html"), toHtml(a.title, s));
  writeFileSync(join(outdir, "assignment.docx"), toDocx(a.title, s));
  writeFileSync(join(outdir, "answer-key.html"), toHtml(`Answer Key: ${a.title}`, t));
  writeFileSync(join(outdir, "answer-key.docx"), toDocx(`Answer Key: ${a.title}`, t));
  return OUTPUT_FILES.map((f) => join(outdir, f));
}
