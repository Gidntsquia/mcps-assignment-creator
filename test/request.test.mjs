import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRequest } from "../scripts/lib/request.mjs";
import { extractJson } from "../scripts/lib/ai.mjs";

test("requests map to grade, type, unit and standard", () => {
  const cases = [
    ["grade 7 lab on cell membranes", "7", "lab", "Cellular Structure and Processes", "MS-LS1-2"],
    ["grade 6 worksheet on the water cycle", "6", "worksheet", "Atmospheric Phenomenon", "MS-ESS2-4"],
    ["grade 8 CER on why the Moon has phases", "8", "cer", "A Voyage through Space", "MS-ESS1-1"],
    ["7th grade quiz about natural selection", "7", "quiz", "Evolutionary Biology", "MS-LS4-4"]
  ];
  for (const [req, grade, type, unit, standard] of cases) {
    const r = parseRequest(req);
    assert.deepEqual([r.grade, r.type, r.unit, r.standard], [grade, type, unit, standard], req);
  }
});

test("unknown topics and grades are refused", () => {
  assert.throws(() => parseRequest("grade 7 worksheet on the French Revolution"), /could not match/);
  assert.throws(() => parseRequest("grade 4 worksheet on plants"), /grades 6, 7 and 8/);
});

test("extractJson handles fences and stray text", () => {
  assert.deepEqual(extractJson('Here:\n```json\n{"a": 1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('x [{"f": "a]b"}] y', "array"), [{ f: "a]b" }]);
  assert.throws(() => extractJson("nothing"));
});
