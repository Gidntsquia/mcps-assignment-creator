// Driver tests. The AI is always replaced: no claude call, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const fixture = (t) => join(root, "fixtures", `${t}.json`);
const helper = (h) => join(root, "test", "helpers", h);

function gen(request, outdir, env) {
  return spawnSync("bash", [join(root, "scripts", "generate.sh"), request, outdir], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, MCPS_AI_PROVIDER: "none-in-tests", ...env }
  });
}

test("clean draft and clean critic write all five files", () => {
  const out = join(mkdtempSync(join(tmpdir(), "mcps-gen-")), "ok");
  const r = gen("grade 7 lab on cell membranes", out, { MCPS_GENERATE_CMD: `cat '${fixture("lab")}'`, MCPS_CRITIC_CMD: "echo []" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout.trim().split("\n").length, 1);
  assert.deepEqual(readdirSync(out).sort(), ["answer-key.docx", "answer-key.html", "assignment.docx", "assignment.html", "assignment.json"]);
});

test("a tell that never goes away fails after 3 rounds and writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "mcps-gen-"));
  const a = JSON.parse(readFileSync(fixture("worksheet"), "utf8"));
  a.items[0].prompt = "Let's delve into this fascinating topic. What is an air mass?";
  writeFileSync(join(dir, "bad.json"), JSON.stringify(a));
  const out = join(dir, "fail");
  const r = gen("grade 6 worksheet on weather", out, { MCPS_GENERATE_CMD: `cat '${join(dir, "bad.json")}'`, MCPS_CRITIC_CMD: "echo []" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /failed: AI prose remained after 3 rounds/);
  assert.match(r.stdout, /items\[0\]\.prompt: "delve"/);
  assert.equal((r.stderr.match(/checking/g) || []).length, 3);
  assert.ok(!existsSync(out));
});

test("a flagged field is sent back alone and the patched draft passes", () => {
  const dir = mkdtempSync(join(tmpdir(), "mcps-gen-"));
  const a = JSON.parse(readFileSync(fixture("worksheet"), "utf8"));
  a.items[0].prompt = "Imagine a big blob of air. What is an air mass?";
  writeFileSync(join(dir, "first.json"), JSON.stringify(a));
  writeFileSync(join(dir, "patch.json"), JSON.stringify({ "items[0].prompt": "What is an air mass?" }));
  const out = join(dir, "ok");
  const r = gen("grade 6 worksheet on weather", out, {
    MCPS_GENERATE_CMD: `node '${helper("fake-writer.mjs")}'`,
    FAKE_STATE: join(dir, "n"),
    FAKE_FIRST: join(dir, "first.json"),
    FAKE_LATER: join(dir, "patch.json"),
    MCPS_CRITIC_CMD: "echo []"
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /clean in round 2/);
  assert.equal(JSON.parse(readFileSync(join(out, "assignment.json"), "utf8")).items[0].prompt, "What is an air mass?");
});

test("critic findings also trigger a rewrite", () => {
  const dir = mkdtempSync(join(tmpdir(), "mcps-gen-"));
  const a = JSON.parse(readFileSync(fixture("worksheet"), "utf8"));
  a.items[2].prompt = "So, what is a front, anyway?";
  writeFileSync(join(dir, "first.json"), JSON.stringify(a));
  writeFileSync(join(dir, "patch.json"), JSON.stringify({ "items[2].prompt": "What is a front?" }));
  const r = gen("grade 6 worksheet on weather", join(dir, "ok"), {
    MCPS_GENERATE_CMD: `node '${helper("fake-writer.mjs")}'`,
    FAKE_STATE: join(dir, "n"),
    FAKE_FIRST: join(dir, "first.json"),
    FAKE_LATER: join(dir, "patch.json"),
    MCPS_CRITIC_CMD: `node '${helper("fake-critic.mjs")}'`,
    FAKE_QUOTE: "anyway"
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /items\[2\]\.prompt: "anyway"/);
  assert.match(r.stdout, /clean in round 2/);
});

test("the Gemini seam is documented but not built", () => {
  const r = gen("grade 7 lab on cell membranes", join(mkdtempSync(join(tmpdir(), "mcps-gen-")), "x"), { MCPS_AI_PROVIDER: "gemini" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /Gemini adapter is not built/);
});
