import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allFixedStrings } from '../scripts/lib/fixed-text.mjs';
import { flagText, loadTells } from '../scripts/lib/tells.mjs';
import { renderAll } from '../scripts/lib/render.mjs';
import { fixture, TYPES, htmlText } from './helpers.mjs';

const tells = loadTells();

test('fixed template wording passes the flagger', () => {
  for (const s of allFixedStrings()) assert.deepEqual(flagText('fixed', s, tells), [], s);
});

test('the whole visible text of every rendered page passes the flagger', () => {
  for (const t of TYPES) {
    const files = renderAll(fixture(t));
    for (const name of ['assignment.html', 'answer-key.html']) {
      const found = flagText(name, htmlText(files[name]), tells);
      assert.deepEqual(found.map((h) => h.match), [], `${t}/${name}`);
    }
  }
});
