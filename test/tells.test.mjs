import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flagAssignment, flagText, loadTells } from '../scripts/lib/tells.mjs';
import { fixture, TYPES, ROOT } from './helpers.mjs';

const tells = loadTells();
const hits = (s) => flagText('x', s, tells).map((h) => h.match.toLowerCase());

test('the tells list has at least 40 entries', () => {
  const raw = JSON.parse(readFileSync(join(ROOT, 'data/ai-tells.json'), 'utf8'));
  assert.ok(raw.length >= 40);
  for (const t of ['delve', 'fascinating', 'crucial', 'tapestry', 'Imagine', 'In conclusion', 'em dash', 'emoji', 'not just X but Y', 'rule-of-three adjectives', "let's"])
    assert.ok(raw.some((e) => e.match === t), t);
});

test('fixtures have no tells', () => {
  for (const t of TYPES) assert.deepEqual(flagAssignment(fixture(t), tells), [], t);
});

test('catches the usual tells', () => {
  assert.ok(hits("Let's delve into this fascinating topic.").includes('delve'));
  assert.ok(hits("Let's delve into this fascinating topic.").includes("let's"));
  assert.ok(hits('Imagine you are a raindrop.').includes('imagine'));
  assert.ok(hits('Water moves — fast.').length);
  assert.ok(hits('Clouds are cool ☁️').length);
  assert.ok(hits('Record the data!').includes('!'));
  assert.ok(hits('In conclusion, water moves.').length);
  assert.ok(hits('Remember, wear goggles.').length);
  assert.ok(hits('It is not just water but energy.').length);
  assert.ok(hits('Students explore the cycle.').includes('explore'));
  assert.ok(hits('a creative, thoughtful, and curious scientist').length);
  assert.ok(hits('**Claim:** text').length);
  assert.ok(hits('Have you ever wondered why it rains?').length);
});

test('plain science wording is not flagged', () => {
  for (const s of [
    'The cell membrane lets water pass through.',
    'Name the three states: melting, freezing, and boiling points.',
    'The ____ is where photosynthesis happens.',
    'What is the power of the motor in watts?',
    'Record the temperature every 10 minutes.',
    'Which unit studies Dynamic Earth?',
  ])
    assert.deepEqual(hits(s), [], s);
});
