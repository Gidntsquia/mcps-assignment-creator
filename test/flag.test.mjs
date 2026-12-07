import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { findTells } from "../scripts/lib/tells.mjs";
import { TYPES, fixture, tmp } from "./helpers.mjs";

test("all four fixtures are clean", () => {
  for (const t of TYPES) assert.deepEqual(findTells(fixture(t)), [], t);
});

test("flag.mjs names delve and the field it is in", () => {
  const dir = tmp("flag");
  const a = fixture("worksheet");
  a.items[1].question += " Let's delve into this fascinating topic.";
  const f = join(dir, "bad.json");
  writeFileSync(f, JSON.stringify(a));
  const r = spawnSync("node", ["scripts/flag.mjs", f], { encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /items\[1\]\.question: "delve"/);
  assert.match(r.stdout, /fascinating/);
  assert.match(r.stdout, /Let's/);
});

test("flag.mjs exits 0 on a clean file", () => {
  const r = spawnSync("node", ["scripts/flag.mjs", "fixtures/cer.json"], { encoding: "utf8" });
  assert.equal(r.status, 0);
});

test("em dashes, exclamation marks and emoji are flagged", () => {
  const a = fixture("quiz");
  a.items[0].question = "What is speed — really?";
  a.items[1].question = "Which way does the rope move!";
  a.items[2].question = "Which kick is best ⚽";
  const ids = findTells(a).map((h) => h.id);
  assert.ok(ids.includes("em-dash") && ids.includes("exclamation") && ids.includes("emoji"));
});
