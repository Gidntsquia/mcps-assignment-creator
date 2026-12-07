// Writes the student sheet and teacher page (HTML and .docx) for one assignment. No AI call.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { studentBlocks, teacherBlocks, TEXT } from "./layout.mjs";
import { toHtml } from "./html.mjs";
import { toDocx } from "./docx.mjs";

export const OUTPUT_FILES = ["assignment.html", "assignment.docx", "answer-key.html", "answer-key.docx"];

export function renderAll(a, outdir) {
  mkdirSync(outdir, { recursive: true });
  const s = studentBlocks(a);
  const t = teacherBlocks(a);
  const keyTitle = TEXT.keyTitle(a.title);
  writeFileSync(join(outdir, "assignment.html"), toHtml(a.title, s));
  writeFileSync(join(outdir, "assignment.docx"), toDocx(a.title, s));
  writeFileSync(join(outdir, "answer-key.html"), toHtml(keyTitle, t));
  writeFileSync(join(outdir, "answer-key.docx"), toDocx(keyTitle, t));
  return OUTPUT_FILES.map((f) => join(outdir, f));
}
