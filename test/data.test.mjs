import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findInText } from "../scripts/lib/tells.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));

test("policy rules all carry an MCPS source and a retrieval date", () => {
  const { rules } = read("data/mcps-policy.json");
  assert.ok(rules.filter((r) => r.topic === "grading").length >= 2);
  assert.ok(rules.filter((r) => r.topic === "homework").length >= 1);
  const ids = new Set();
  for (const r of rules) {
    assert.ok(r.id && !ids.has(r.id), `unique id ${r.id}`);
    ids.add(r.id);
    assert.ok(["grading", "homework"].includes(r.topic));
    assert.ok(r.rule.length > 20);
    assert.match(r.source_url, /^https:\/\/www\.montgomeryschoolsmd\.org\//);
    assert.match(r.retrieved, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("curriculum has at least 3 units per grade with topics and NGSS codes", () => {
  const c = read("data/curriculum.json");
  assert.match(c.source_url, /montgomeryschoolsmd\.org/);
  for (const g of ["6", "7", "8"]) {
    const units = c.grades[g].units;
    assert.ok(units.length >= 3);
    for (const u of units) {
      assert.ok(u.name && u.topics.length && u.ngss.length);
      for (const code of u.ngss) {
        assert.match(code, /^MS-(PS|LS|ESS|ETS)\d-\d+$/);
        assert.ok(c.ngss_titles[code], `title for ${code}`);
      }
    }
  }
});

test("unit names never trip the word-list flagger", () => {
  const c = read("data/curriculum.json");
  for (const g of ["6", "7", "8"]) for (const u of c.grades[g].units) assert.deepEqual(findInText(u.name), [], u.name);
});

test("tells list has at least 40 entries, each with a working pattern and examples", () => {
  const tells = read("data/ai-tells.json");
  assert.ok(tells.length >= 40);
  for (const t of tells) {
    assert.ok(t.id && t.tell && t.pattern && Array.isArray(t.examples));
    new RegExp(t.pattern, "giu");
  }
});

test("each tell catches its own example", () => {
  const samples = {
    "not-just-but": "Cells are not just small but busy.",
    emoji: "Water cycle \u{1F30A}",
    "rule-of-three": "Be careful, respectful, and responsible.",
    "chatty-start": "So, what happens next?",
    "markdown-bold": "**Step 1:** pour water"
  };
  for (const t of read("data/ai-tells.json")) {
    const text = samples[t.id] || t.examples[0];
    assert.ok(findInText(text).some((h) => h.id === t.id), `${t.id} should catch ${JSON.stringify(text)}`);
  }
});

test("plain science wording is not flagged", () => {
  for (const s of [
    "It lets water move in and out of the cell.",
    "Melting, freezing, and boiling are changes of state.",
    "The Moon reflects light from the sun.",
    "Record the temperature every 2 minutes for 10 minutes.",
    "Pour 100 mL of water into the beaker."
  ])
    assert.deepEqual(findInText(s), [], s);
});
