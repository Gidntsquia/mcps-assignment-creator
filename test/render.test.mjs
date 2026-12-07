import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { writeRendered, renderAll } from '../scripts/lib/render.mjs';
import { fixture, TYPES, tmp, htmlText } from './helpers.mjs';

// Read one file out of a zip produced by scripts/lib/zip.mjs.
function unzipEntry(buf, name) {
  let off = 0;
  while (buf.readUInt32LE(off) === 0x04034b50) {
    const csize = buf.readUInt32LE(off + 18);
    const nlen = buf.readUInt16LE(off + 26);
    const xlen = buf.readUInt16LE(off + 28);
    const n = buf.slice(off + 30, off + 30 + nlen).toString();
    const data = buf.slice(off + 30 + nlen + xlen, off + 30 + nlen + xlen + csize);
    if (n === name) return inflateRawSync(data).toString('utf8');
    off += 30 + nlen + xlen + csize;
  }
  return null;
}

test('each fixture renders four files and the Word files hold word/document.xml', () => {
  for (const t of TYPES) {
    const dir = tmp();
    writeRendered(fixture(t), dir);
    for (const f of ['assignment.html', 'assignment.docx', 'answer-key.html', 'answer-key.docx']) assert.ok(existsSync(join(dir, f)), `${t}/${f}`);
    for (const f of ['assignment.docx', 'answer-key.docx']) {
      const xml = unzipEntry(readFileSync(join(dir, f)), 'word/document.xml');
      assert.ok(xml && xml.includes('<w:body>'), `${t}/${f}`);
      assert.ok(unzipEntry(readFileSync(join(dir, f)), '[Content_Types].xml'));
    }
  }
});

test('student sheets carry no points, due date, deadline or answers', () => {
  for (const t of TYPES) {
    const a = fixture(t);
    const html = renderAll(a)['assignment.html'];
    assert.doesNotMatch(html, /due date|deadline|[0-9]+ *(points?|pts)\b/i, t);
    assert.match(html, /Name<i><\/i>/);
    assert.match(html, /Period/);
    const text = htmlText(html);
    if (t === 'lab') for (const q of a.analysis) assert.ok(!text.includes(q.answer), 'lab answer leaked');
    if (t === 'cer') assert.ok(!text.includes(a.sample.reasoning), 'cer answer leaked');
    if (t === 'worksheet' || t === 'quiz') for (const q of a.questions.filter((x) => !x.choices)) assert.ok(!text.includes(q.answer));
  }
});

test('teacher pages show grading category, time, unit and standard', () => {
  for (const t of TYPES) {
    const html = renderAll(fixture(t))['answer-key.html'];
    assert.match(html, /Grading category: (All Tasks|Practice\/Preparation)/);
    assert.match(html, /Estimated time: *[0-9]+ min/);
    assert.match(html, /Unit: Grade [678], Unit \d/);
    assert.match(html, /MS-(PS|LS|ESS|ETS)[0-9]-[0-9]+/);
  }
  assert.match(renderAll(fixture('worksheet'))['answer-key.html'], /Practice\/Preparation/);
  assert.match(renderAll(fixture('lab'))['answer-key.html'], /All Tasks/);
});

test('lab sheet has the labelled sections and an empty data table', () => {
  const html = renderAll(fixture('lab'))['assignment.html'];
  for (const h of ['Question', 'Materials', 'Safety', 'Procedure', 'Data Table', 'Analysis Questions']) assert.match(html, new RegExp(`<h2>${h}</h2>`));
  assert.match(html, /<table class="blank">/);
});

test('CER teacher page has sample answer and a claim/evidence/reasoning rubric table', () => {
  const html = renderAll(fixture('cer'))['answer-key.html'];
  const box = html.indexOf('Grading category:');
  const sample = html.indexOf('Sample Answer');
  const rubric = html.indexOf('<h2>Rubric</h2>');
  assert.ok(box > 0 && sample > box && rubric > sample);
  for (const r of ['Claim', 'Evidence', 'Reasoning']) assert.match(html, new RegExp(`<td class="crit">${r}</td>`));
  assert.match(html, /<th>Level 4<\/th><th>Level 3<\/th><th>Level 2<\/th><th>Level 1<\/th>/);
});

test('print layout is black on white at letter size', () => {
  const html = renderAll(fixture('lab'))['assignment.html'];
  assert.match(html, /@page \{ size: letter/);
  assert.match(html, /background: #fff; color: #000/);
  assert.match(html, /break-before: page/);
});
