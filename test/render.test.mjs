import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderAll } from "../scripts/lib/render.mjs";

const load = (t) => JSON.parse(readFileSync(new URL(`../fixtures/${t}.json`, import.meta.url), "utf8"));

for (const t of ["worksheet", "lab", "quiz", "cer"]) {
  test(`renders ${t}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "mcps-test-"));
    try {
      const a = load(t);
      renderAll(a, dir);
      const sheet = readFileSync(join(dir, "assignment.html"), "utf8");
      const key = readFileSync(join(dir, "answer-key.html"), "utf8");
      assert.ok(sheet.includes(a.title.replace(/'/g, "'")) || sheet.includes("<h1>"));
      assert.match(sheet, /Name:/);
      assert.doesNotMatch(sheet, /due date|deadline|[0-9]+ *(points?|pts)\b/i);
      assert.match(key, /Grading category:/);
      assert.match(key, /Estimated time: *[0-9]+ min/);
      assert.match(key, /Unit:/);
      assert.match(key, /MS-(PS|LS|ESS|ETS)[0-9]-[0-9]+/);
      if (t !== "worksheet") assert.match(key, /Rubric/);
      for (const f of ["assignment.docx", "answer-key.docx"]) {
        const buf = readFileSync(join(dir, f));
        assert.equal(buf.readUInt32LE(0), 0x04034b50, "zip signature");
        assert.ok(buf.includes(Buffer.from("word/document.xml")));
      }
      // Answers stay off the student sheet.
      const answers = (a.items || a.analysis || []).map((x) => x.answer).filter((x) => !(a.items || []).some((i) => i.choices && i.answer === x));
      for (const x of answers) assert.ok(!sheet.includes(x), `answer leaked: ${x}`);
      if (a.sample) assert.ok(!sheet.includes(a.sample.reasoning));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("lab sheet has the labelled sections and an empty data table", () => {
  const dir = mkdtempSync(join(tmpdir(), "mcps-test-"));
  try {
    renderAll(load("lab"), dir);
    const s = readFileSync(join(dir, "assignment.html"), "utf8");
    for (const h of ["Question", "Materials", "Safety", "Procedure", "Data Table", "Analysis Questions"]) assert.ok(s.includes(`<h2>${h}</h2>`), h);
    assert.equal((s.match(/class="empty"/g) || []).length, 3 * 5);
    assert.match(s, /<ol>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
