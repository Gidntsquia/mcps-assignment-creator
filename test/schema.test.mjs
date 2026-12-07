import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate, aiFields, sentenceCount, wordCount, setPath, getPath } from "../scripts/lib/schema.mjs";

const load = (t) => JSON.parse(readFileSync(new URL(`../fixtures/${t}.json`, import.meta.url), "utf8"));
const TYPES = ["worksheet", "lab", "quiz", "cer"];

test("all four fixtures are valid", () => {
  for (const t of TYPES) assert.deepEqual(validate(load(t)), [], t);
});

test("a field over its word cap is rejected with its path", () => {
  const a = load("worksheet");
  a.items[0].prompt += " extra".repeat(60);
  const errs = validate(a);
  assert.ok(errs.some((e) => e.path === "items[0].prompt" && /cap is 45/.test(e.message)));
});

test("every AI field is capped, so 60 extra words fail anywhere", () => {
  for (const t of TYPES) {
    for (const f of aiFields(load(t))) {
      const a = load(t);
      setPath(a, f.path, `${f.text}${" extra".repeat(60)}`);
      assert.ok(validate(a).length > 0, `${t} ${f.path}`);
    }
  }
});

test("more than three sentences is rejected", () => {
  const a = load("lab");
  a.analysis[0].answer = "One. Two. Three. Four.";
  assert.ok(validate(a).some((e) => e.path === "analysis[0].answer" && /sentences/.test(e.message)));
  assert.equal(sentenceCount("The mass was 3.5 g. It grew."), 2);
  assert.equal(wordCount("  a  b c "), 3);
});

test("unknown fields, points and wrong units are rejected", () => {
  const a = load("quiz");
  a.points = "10 points";
  assert.ok(validate(a).some((e) => e.path === "points"));
  const b = load("lab");
  b.unit = "Not a unit";
  assert.ok(validate(b).some((e) => e.path === "unit"));
  const c = load("lab");
  c.standard = "MS-PS1-1";
  assert.ok(validate(c).some((e) => e.path === "standard"));
});

test("CER rubric must have claim, evidence and reasoning rows", () => {
  const a = load("cer");
  a.rubric.rows.pop();
  assert.ok(validate(a).some((e) => e.path === "rubric.rows"));
});

test("multiple choice answers must match a choice", () => {
  const a = load("worksheet");
  a.items[1].answer = "something else";
  assert.ok(validate(a).some((e) => e.path === "items[1].answer"));
});

test("aiFields skips metadata and paths round-trip", () => {
  const a = load("cer");
  const paths = aiFields(a).map((f) => f.path);
  assert.ok(!paths.includes("unit") && !paths.includes("standard"));
  assert.ok(paths.includes("rubric.rows[2].cells[0]"));
  assert.equal(getPath(a, "data.rows[1][0]"), "Ceramic mug");
});
