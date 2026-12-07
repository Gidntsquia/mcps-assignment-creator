import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { renderAll } from "../scripts/lib/render.mjs";
import { studentBlocks, teacherBlocks } from "../scripts/lib/model.mjs";
import { findInText } from "../scripts/lib/tells.mjs";
import { TYPES, fixture, tmp, unzipEntry, htmlText, docxText } from "./helpers.mjs";

const dir = tmp("render");
const out = {};
for (const t of TYPES) {
  renderAll(fixture(t), join(dir, t));
  out[t] = (f) => readFileSync(join(dir, t, f));
}

test("each fixture renders four files", () => {
  for (const t of TYPES)
    for (const f of ["assignment.html", "assignment.docx", "answer-key.html", "answer-key.docx"])
      assert.ok(existsSync(join(dir, t, f)), `${t}/${f}`);
});

test("docx files are zips with word/document.xml holding the text", () => {
  for (const t of TYPES) {
    const a = fixture(t);
    const s = docxText(unzipEntry(out[t]("assignment.docx"), "word/document.xml"));
    assert.ok(s.includes(a.title));
    assert.match(s, /Name/);
    const k = docxText(unzipEntry(out[t]("answer-key.docx"), "word/document.xml"));
    assert.match(k, /Grading category:/);
    assert.match(k, new RegExp(a.standard));
    assert.match(unzipEntry(out[t]("assignment.docx"), "[Content_Types].xml"), /wordprocessingml/);
  }
});

test("student sheets have no due date, deadline or points, and show no answers", () => {
  for (const t of TYPES) {
    const html = out[t]("assignment.html").toString();
    assert.doesNotMatch(html, /due date|deadline|[0-9]+ *(points?|pts)\b/i);
    assert.match(html, /Name/);
    assert.match(html, /Period/);
  }
  const lab = htmlText(out.lab("assignment.html").toString());
  for (const q of fixture("lab").analysis) assert.ok(!lab.includes(q.answer));
  const cer = htmlText(out.cer("assignment.html").toString());
  assert.ok(!cer.includes(fixture("cer").answer.claim));
});

test("teacher pages show category, time, unit and standard", () => {
  for (const t of TYPES) {
    const html = out[t]("answer-key.html").toString();
    assert.match(html, /Grading category: (All Tasks|Practice\/Preparation)/);
    assert.match(html, /Estimated time: *[0-9]+ min/);
    assert.match(html, /Unit:/);
    assert.match(html, /MS-(PS|LS|ESS|ETS)[0-9]-[0-9]+/);
  }
});

test("lab sheet has its labelled sections in order and an empty data table", () => {
  const html = out.lab("assignment.html").toString();
  const order = ["Question", "Materials", "Safety", "Procedure", "Data", "Analysis"].map((h) => html.indexOf(`<h2>${h}</h2>`));
  assert.ok(order.every((i) => i > 0));
  assert.deepEqual([...order].sort((x, y) => x - y), order);
  assert.match(html, /<table class="blank">/);
});

test("CER teacher page has box, then sample answer, then a Claim/Evidence/Reasoning rubric table", () => {
  const html = out.cer("answer-key.html").toString();
  const box = html.indexOf('class="box"');
  const sample = html.indexOf("Sample Answer");
  const rubric = html.indexOf('class="rubric"');
  assert.ok(box > 0 && box < sample && sample < rubric);
  for (const row of ["Claim", "Evidence", "Reasoning"]) assert.match(html.slice(rubric), new RegExp(`<td>${row}</td>`));
  assert.match(html, /Score 4.*Score 3.*Score 2.*Score 1/s);
});

test("fixed template wording passes the flagger", () => {
  // The fixtures are clean, so any hit on a whole rendered page comes from the template.
  for (const t of TYPES) {
    for (const f of ["assignment.html", "answer-key.html"]) {
      assert.deepEqual(findInText(htmlText(out[t](f).toString())), [], `${t}/${f}`);
    }
    for (const f of ["assignment.docx", "answer-key.docx"]) {
      assert.deepEqual(findInText(docxText(unzipEntry(out[t](f), "word/document.xml"))), [], `${t}/${f}`);
    }
    const blocks = [...studentBlocks(fixture(t)), ...teacherBlocks(fixture(t))];
    for (const b of blocks) if (b.text) assert.deepEqual(findInText(b.text), [], b.text);
  }
});

test("render.mjs refuses an invalid file and re-renders an edited one", () => {
  const bad = spawnSync("node", ["scripts/render.mjs", "package.json", join(dir, "x")], { encoding: "utf8" });
  assert.notEqual(bad.status, 0);
  const ok = spawnSync("node", ["scripts/render.mjs", "fixtures/quiz.json", join(dir, "again")], { encoding: "utf8" });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /answer-key\.docx/);
});
