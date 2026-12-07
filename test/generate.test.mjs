import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draftPrompt, criticPrompt } from "../scripts/lib/prompts.mjs";
import { resolveRequest } from "../scripts/lib/curriculum.mjs";
import { fixture, tmp } from "./helpers.mjs";

const FILES = ["assignment.json", "assignment.html", "assignment.docx", "answer-key.html", "answer-key.docx"];

function run(request, outdir, env) {
  // No real AI: both commands are always replaced in tests.
  return spawnSync("bash", ["scripts/generate.sh", request, outdir], {
    encoding: "utf8",
    env: { ...process.env, MCPS_AI: "none", ...env }
  });
}

test("clean draft and empty critic: exit 0 and five files", () => {
  const out = join(tmp("gen-ok"), "o");
  const r = run("grade 7 lab on cell membranes", out, { MCPS_GENERATE_CMD: "cat fixtures/lab.json", MCPS_CRITIC_CMD: "echo []" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const f of FILES) assert.ok(existsSync(join(out, f)), f);
  assert.match(r.stdout.trim(), /^wrote .*assignment\.json.*answer-key\.docx$/);
});

test("a tell that never goes away: 3 rounds, failure line, no files", () => {
  const dir = tmp("gen-fail");
  const bad = fixture("worksheet");
  bad.items[0].question += " Let's delve into this fascinating topic.";
  writeFileSync(join(dir, "bad.json"), JSON.stringify(bad));
  const out = join(dir, "o");
  const r = run("grade 6 worksheet on weather", out, { MCPS_GENERATE_CMD: `cat ${join(dir, "bad.json")}`, MCPS_CRITIC_CMD: "echo []" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /failed: AI prose remained after 3 rounds/);
  assert.match(r.stdout, /items\[0\]\.question: "delve"/);
  assert.equal((r.stderr.match(/^round \d: validator/gm) || []).length, 3);
  assert.ok(!existsSync(out) || readdirSync(out).length === 0);
});

test("flagged fields go back for a rewrite and the second round is clean", () => {
  const dir = tmp("gen-fix");
  const out = join(dir, "o");
  const counter = join(dir, "critic-calls");
  const r = run("grade 6 worksheet on the water cycle", out, {
    MCPS_GENERATE_CMD: "node test/fake-ai.mjs writer worksheet",
    MCPS_CRITIC_CMD: `node test/fake-ai.mjs critic ${counter}`
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /round 1: 0 validator problem\(s\), 2 word-list hit\(s\), 1 AI prose finding\(s\)/);
  assert.match(r.stderr, /dropped 1 finding/);
  assert.match(r.stderr, /round 2: clean/);
  const a = JSON.parse(readFileSync(join(out, "assignment.json"), "utf8"));
  assert.equal(a.items[0].question, fixture("worksheet").items[0].question);
  assert.equal(readFileSync(counter, "utf8"), "2");
});

test("fixed fields come from the request and the data files", () => {
  const out = join(tmp("gen-meta"), "o");
  const r = run("grade 6 worksheet on weather", out, { MCPS_GENERATE_CMD: "cat fixtures/worksheet.json", MCPS_CRITIC_CMD: "echo []" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const a = JSON.parse(readFileSync(join(out, "assignment.json"), "utf8"));
  assert.equal(a.topic, "weather");
  assert.equal(a.unit, "Atmospheric Phenomenon");
  assert.equal(a.grading_category, "Practice/Preparation");
});

test("an unusable reply is retried, then reported as a failure", () => {
  const out = join(tmp("gen-junk"), "o");
  const r = run("grade 8 quiz on forces", out, { MCPS_GENERATE_CMD: "echo not json", MCPS_CRITIC_CMD: "echo []" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /failed: AI prose remained after 3 rounds/);
  assert.ok(!existsSync(out));
});

test("the first draft prompt carries the tells list and a plain example", () => {
  const ctx = { ...resolveRequest("grade 8 CER on why the Moon has phases"), grading_category: "All Tasks" };
  const p = draftPrompt("grade 8 CER on why the Moon has phases", ctx);
  for (const s of ["delve", "Let's", "In conclusion", "MS-ESS1-1", "A Voyage through Space", "Wolves and Deer", "rubric"]) assert.ok(p.includes(s), s);
  const c = criticPrompt(fixture("cer"));
  assert.ok(c.includes("tapestry") && c.includes("scenario") && !c.includes('"grading_category"'));
});
