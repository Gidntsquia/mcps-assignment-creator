import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveRequest } from "../scripts/lib/curriculum.mjs";
import { gradingCategory } from "../scripts/lib/policy.mjs";

test("requests resolve to grade, type, unit and standard", () => {
  const cases = [
    ["grade 7 lab on cell membranes", 7, "lab", "Cellular Structure and Processes", "MS-LS1-2"],
    ["grade 6 worksheet on the water cycle", 6, "worksheet", "Atmospheric Phenomenon", "MS-ESS2-4"],
    ["grade 8 CER on why the Moon has phases", 8, "cer", "A Voyage through Space", "MS-ESS1-1"],
    ["8th grade quiz on chemical reactions", 8, "quiz", "Matter and Its Interactions", "MS-PS1-2"]
  ];
  for (const [req, grade, type, unit, std] of cases) {
    const r = resolveRequest(req);
    assert.equal(r.grade, grade, req);
    assert.equal(r.type, type, req);
    assert.equal(r.unit, unit, req);
    assert.equal(r.standard, std, req);
  }
});

test("a request with no grade picks the grade whose unit matches", () => {
  assert.equal(resolveRequest("quiz on natural selection").grade, 7);
  assert.equal(resolveRequest("worksheet on plate tectonics").grade, 6);
});

test("grading categories follow the MCPS categories", () => {
  assert.equal(gradingCategory("worksheet"), "Practice/Preparation");
  for (const t of ["lab", "quiz", "cer"]) assert.equal(gradingCategory(t), "All Tasks");
});
