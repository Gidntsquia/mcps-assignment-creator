import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { validate, CAPS } from "../scripts/lib/schema.mjs";
import { sentenceCount, wordCount } from "../scripts/lib/text.mjs";
import { TYPES, fixture, tmp } from "./helpers.mjs";

const words = (n) => Array.from({ length: n }, () => "word").join(" ");

test("all four fixtures are valid", () => {
  for (const t of TYPES) assert.deepEqual(validate(fixture(t)), [], t);
});

test("word and sentence counting", () => {
  assert.equal(wordCount("  one two  three "), 3);
  assert.equal(sentenceCount("One. Two? Three!"), 3);
  assert.equal(sentenceCount("It is 2.5 cm long."), 1);
});

test("each cap is enforced", () => {
  const cases = [
    ["worksheet", (a) => (a.items[0].question = words(CAPS.question + 1)), "items[0].question"],
    ["worksheet", (a) => (a.items[0].choices[1] = words(CAPS.choice + 1)), "items[0].choices[1]"],
    ["lab", (a) => (a.steps[0] = words(CAPS.step + 1)), "steps[0]"],
    ["lab", (a) => (a.rubric[0].levels[0] = words(CAPS.rubric + 1)), "rubric[0].levels[0]"],
    ["quiz", (a) => (a.items[3].answer = words(CAPS.answer + 1)), "items[3].answer"],
    ["cer", (a) => (a.scenario = words(CAPS.scenario + 1)), "scenario"],
    ["lab", (a) => (a.scenario = words(CAPS.scenario + 1)), "scenario"],
    ["cer", (a) => (a.prompt = "One. Two. Three. Four?"), "prompt"]
  ];
  for (const [t, change, path] of cases) {
    const a = fixture(t);
    change(a);
    assert.ok(validate(a).some((p) => p.path === path), `${t} ${path}`);
  }
});

test("structure problems are caught", () => {
  const a = fixture("worksheet");
  a.introduction = "Welcome to the water cycle.";
  a.items[0].answer = "Not a choice";
  delete a.title;
  const paths = validate(a).map((p) => p.path);
  assert.ok(paths.includes("introduction"));
  assert.ok(paths.includes("items[0].answer"));
  assert.ok(paths.includes("title"));

  const c = fixture("cer");
  c.rubric[1].criterion = "Data";
  assert.ok(validate(c).some((p) => p.path === "rubric[1].criterion"));
});

test("validate.mjs exits non-zero and names the field", () => {
  const dir = tmp("validate");
  const a = fixture("worksheet");
  a.items[2].question += " " + words(60);
  const f = join(dir, "bad.json");
  writeFileSync(f, JSON.stringify(a));
  const r = spawnSync("node", ["scripts/validate.mjs", f], { encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /items\[2\]\.question: \d+ words, cap is 45/);
  const ok = spawnSync("node", ["scripts/validate.mjs", "fixtures/lab.json"], { encoding: "utf8" });
  assert.equal(ok.status, 0);
});
