import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRequest } from '../scripts/lib/request.mjs';

test('parses grade, type and unit from a request', () => {
  const cases = [
    ['grade 7 lab on cell membranes', '7', 'lab', 'Cellular Structure and Processes'],
    ['grade 6 worksheet on the water cycle', '6', 'worksheet', 'Atmospheric Phenomenon'],
    ['grade 8 CER on why the Moon has phases', '8', 'cer', 'A Voyage through Space'],
    ['8th grade quiz on chemical reactions', '8', 'quiz', 'Matter and Its Interactions'],
    ['grade 7 claim evidence reasoning task about natural selection', '7', 'cer', 'Evolutionary Biology'],
    ['grade 6 earthquakes practice', '6', 'worksheet', 'Dynamic Earth'],
  ];
  for (const [req, grade, type, unit] of cases) {
    const r = parseRequest(req);
    assert.equal(r.grade, grade, req);
    assert.equal(r.type, type, req);
    assert.equal(r.unit, unit, req);
    assert.ok(r.ngssChoices.length > 0);
  }
});

test('a request with no grade picks the grade from the topic', () => {
  assert.equal(parseRequest('lab on photosynthesis').grade, '7');
});

test('a request with no grade and no known topic is an error', () => {
  assert.throws(() => parseRequest('worksheet on stuff'));
});
