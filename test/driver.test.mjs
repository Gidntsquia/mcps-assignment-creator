import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tmp, fixture } from './helpers.mjs';
import { applyRewrite, cleanFindings } from '../scripts/lib/driver.mjs';

const FILES = ['assignment.json', 'assignment.html', 'assignment.docx', 'answer-key.html', 'answer-key.docx'];

function run(request, outdir, env) {
  return spawnSync('bash', [join(ROOT, 'scripts/generate.sh'), request, outdir], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env, PATH: process.env.PATH },
  });
}

test('clean draft and clean critic: exit 0 and five files', () => {
  const out = join(tmp(), 'ok');
  const r = run('grade 7 lab on cell membranes', out, { MCPS_GENERATE_CMD: 'cat fixtures/lab.json', MCPS_CRITIC_CMD: 'echo []' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const f of FILES) assert.ok(existsSync(join(out, f)), f);
  assert.match(r.stdout, /clean in round 1/);
});

test('a tell that never goes away: fail after 3 rounds, no files', () => {
  const dir = tmp();
  const bad = fixture('worksheet');
  bad.questions[1].prompt += " Let's delve into this fascinating topic.";
  writeFileSync(join(dir, 'bad.json'), JSON.stringify(bad));
  const out = join(dir, 'fail');
  const r = run('grade 6 worksheet on weather', out, { MCPS_GENERATE_CMD: `cat ${join(dir, 'bad.json')}`, MCPS_CRITIC_CMD: 'echo []' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /failed: AI prose remained after 3 rounds/);
  assert.match(r.stdout, /questions\[1\]\.prompt: "delve"/);
  assert.equal((r.stderr.match(/^round \d: writing|^round \d: rewriting/gm) || []).length, 3);
  assert.ok(!existsSync(out));
});

test('a flagged field is sent back alone and the fix is merged in round 2', () => {
  const dir = tmp();
  const bad = fixture('worksheet');
  bad.questions[1].prompt = 'Imagine a puddle. What is this step called?';
  writeFileSync(join(dir, 'bad.json'), JSON.stringify(bad));
  writeFileSync(join(dir, 'fix.json'), JSON.stringify({ 'questions[1].prompt': 'Water changes from a liquid to a gas. What is this step called?' }));
  // First call prints the bad draft; later calls save the prompt and print the field fix.
  const cmd = `if [ -f ${dir}/n ]; then cat > ${dir}/prompt2.txt; cat ${dir}/fix.json; else touch ${dir}/n; cat ${dir}/bad.json; fi`;
  const out = join(dir, 'ok');
  const r = run('grade 6 worksheet on the water cycle', out, { MCPS_GENERATE_CMD: cmd, MCPS_CRITIC_CMD: 'echo []' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /clean in round 2/);
  const prompt2 = readFileSync(join(dir, 'prompt2.txt'), 'utf8');
  assert.match(prompt2, /"questions\[1\]\.prompt": "Imagine a puddle/);
  const flagged = prompt2.split('These fields were flagged:')[1].split('What is wrong')[0];
  assert.deepEqual(Object.keys(JSON.parse(flagged)), ['questions[1].prompt']);
  assert.doesNotMatch(prompt2, /Clouds form when water vapor/);
  const a = JSON.parse(readFileSync(join(out, 'assignment.json'), 'utf8'));
  assert.equal(a.questions[1].prompt, 'Water changes from a liquid to a gas. What is this step called?');
});

test('critic findings trigger a rewrite', () => {
  const dir = tmp();
  const finding = JSON.stringify([{ field: 'questions[0].prompt', quote: 'main source of energy', tell: 'test finding' }]);
  writeFileSync(join(dir, 'finding.json'), finding);
  const critic = `if [ -f ${dir}/c ]; then echo []; else touch ${dir}/c; cat ${dir}/finding.json; fi`;
  const out = join(dir, 'ok');
  const r = run('grade 6 worksheet on the water cycle', out, { MCPS_GENERATE_CMD: 'cat fixtures/worksheet.json', MCPS_CRITIC_CMD: critic });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /1 critic finding/);
  assert.match(r.stdout, /clean in round 2/);
});

test('critic findings with quotes not in the field are dropped', () => {
  const a = fixture('worksheet');
  const kept = cleanFindings(
    [
      { field: 'questions[0].prompt', quote: 'main source', tell: 'x' },
      { field: 'questions[0].prompt', quote: 'not there at all', tell: 'x' },
      { field: 'questions[99].prompt', quote: 'x', tell: 'x' },
      { field: 'unit', quote: 'Atmospheric', tell: 'x' },
    ],
    a,
  );
  assert.equal(kept.length, 1);
});

test('applyRewrite merges a field map or replaces with a whole assignment', () => {
  const a = fixture('worksheet');
  const b = applyRewrite(a, { 'questions[0].prompt': 'New?' });
  assert.equal(b.questions[0].prompt, 'New?');
  assert.equal(a.questions[0].prompt.startsWith('What is'), true);
  const c = applyRewrite(a, fixture('worksheet'));
  assert.deepEqual(c, fixture('worksheet'));
});

test('unknown AI provider and the unbuilt Gemini seam give clear errors', () => {
  const out = join(tmp(), 'x');
  const r = run('grade 6 worksheet on the water cycle', out, { MCPS_AI: 'gemini', MCPS_GENERATE_CMD: '', MCPS_CRITIC_CMD: '' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /Gemini adapter is not built yet/);
  assert.ok(!existsSync(out));
});
