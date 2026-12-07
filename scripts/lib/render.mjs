// Writes assignment.html, assignment.docx, answer-key.html and answer-key.docx for one assignment.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { studentBlocks, teacherBlocks } from './pages.mjs';
import { renderHtml } from './render-html.mjs';
import { renderDocx } from './render-docx.mjs';
import { FIXED } from './fixed-text.mjs';

export const OUTPUT_FILES = ['assignment.html', 'assignment.docx', 'answer-key.html', 'answer-key.docx'];

export function renderAll(a) {
  const s = studentBlocks(a);
  const t = teacherBlocks(a);
  const teacherTitle = FIXED.teacherTitlePrefix + a.title;
  return {
    'assignment.html': renderHtml(a.title, s),
    'assignment.docx': renderDocx(a.title, s),
    'answer-key.html': renderHtml(teacherTitle, t),
    'answer-key.docx': renderDocx(teacherTitle, t),
  };
}

export function writeRendered(a, outdir) {
  const files = renderAll(a);
  mkdirSync(outdir, { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(outdir, name), content);
  return Object.keys(files).map((n) => join(outdir, n));
}
