import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { NGSS_RE } from '../scripts/lib/schema.mjs';

const load = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

test('every MCPS rule has text, an MCPS source URL and a retrieval date', () => {
  const { rules } = load('data/mcps-policy.json');
  for (const r of rules) {
    assert.ok(r.id && r.rule.length > 20, r.id);
    assert.ok(['grading', 'homework'].includes(r.topic), r.id);
    assert.match(r.source_url, /^https:\/\/(www\.)?montgomeryschoolsmd\.org\//, r.id);
    assert.match(r.retrieved, /^\d{4}-\d{2}-\d{2}$/, r.id);
  }
  assert.ok(rules.filter((r) => r.topic === 'grading').length >= 2);
  assert.ok(rules.filter((r) => r.topic === 'homework').length >= 1);
  assert.ok(rules.some((r) => r.id === 'grading-categories'));
});

test('curriculum has at least 3 units per grade with NGSS codes', () => {
  const c = load('data/curriculum.json');
  assert.match(c.source_url, /montgomeryschoolsmd\.org/);
  for (const g of ['6', '7', '8']) {
    assert.ok(c.grades[g].units.length >= 3);
    for (const u of c.grades[g].units) {
      assert.ok(u.name && u.topics.length && u.ngss.length);
      for (const code of u.ngss) assert.match(code, NGSS_RE);
    }
  }
});
