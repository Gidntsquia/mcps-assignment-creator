import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, sentenceCount, wordCount } from '../scripts/lib/schema.mjs';
import { fixture, TYPES } from './helpers.mjs';

test('every fixture fits the schema and caps', () => {
  for (const t of TYPES) assert.deepEqual(validate(fixture(t)), [], t);
});

test('a question over 45 words is rejected', () => {
  const a = fixture('worksheet');
  a.questions[0].prompt += ' word'.repeat(45);
  assert.ok(validate(a).some((e) => e.startsWith('questions[0].prompt:') && e.includes('over the cap of 45')));
});

test('caps per field kind', () => {
  const cases = [
    ['lab', (a) => (a.procedure[0] = 'w '.repeat(31)), 'procedure[0]'],
    ['quiz', (a) => (a.questions[0].choices[0] = 'w '.repeat(21)), 'questions[0].choices[0]'],
    ['lab', (a) => (a.rubric[0].levels[0] = 'w '.repeat(26)), 'rubric[0].levels[0]'],
    ['lab', (a) => (a.analysis[0].answer = 'w '.repeat(41)), 'analysis[0].answer'],
    ['cer', (a) => (a.scenario = 'w '.repeat(41)), 'scenario'],
  ];
  for (const [t, edit, path] of cases) {
    const a = fixture(t);
    edit(a);
    assert.ok(validate(a).some((e) => e.startsWith(`${path}:`)), path);
  }
});

test('more than 3 sentences in a field is rejected', () => {
  const a = fixture('worksheet');
  a.questions[4].answer = 'One. Two. Three. Four.';
  assert.ok(validate(a).some((e) => e.includes('4 sentences')));
});

test('sentence and word counting', () => {
  assert.equal(sentenceCount('A car goes 2.5 m in 1 s. What is its speed?'), 2);
  assert.equal(sentenceCount('Wear goggles.'), 1);
  assert.equal(wordCount('  three  short words '), 3);
});

test('extra fields such as an introduction are not allowed', () => {
  const a = fixture('worksheet');
  a.introduction = 'Welcome to the water cycle.';
  assert.ok(validate(a).some((e) => e.startsWith('introduction: field not allowed')));
});

test('a multiple choice answer must match a choice', () => {
  const a = fixture('worksheet');
  a.questions[0].answer = 'Sun';
  assert.ok(validate(a).some((e) => e.startsWith('questions[0].answer')));
});

test('CER rubric rows are claim, evidence, reasoning', () => {
  const a = fixture('cer');
  a.rubric[1].criterion = 'Data';
  assert.ok(validate(a).some((e) => e.startsWith('rubric[1].criterion')));
});

test('bad NGSS code and grade are rejected', () => {
  const a = fixture('lab');
  a.ngss = 'HS-LS1-2';
  a.grade = '9';
  const e = validate(a);
  assert.ok(e.some((x) => x.startsWith('ngss')));
  assert.ok(e.some((x) => x.startsWith('grade')));
});
