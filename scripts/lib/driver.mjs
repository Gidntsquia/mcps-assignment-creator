// The generate loop: request -> draft -> validate + flag + critic -> rewrite flagged fields -> ...
// At most MAX_ROUNDS rounds. Writes files only when an assignment comes out clean.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseRequest } from './request.mjs';
import { validate, getPath, setPath } from './schema.mjs';
import { flagAssignment, formatHit, loadTells } from './tells.mjs';
import { writeCall, criticCall, extractJson } from './ai.mjs';
import { draftPrompt, fieldRewritePrompt, fullRewritePrompt, criticPrompt } from './prompts.mjs';
import { renderAll } from './render.mjs';

export const MAX_ROUNDS = 3;
const META = new Set(['type', 'grade', 'unit', 'topic', 'ngss']);
const log = (s) => process.stderr.write(`${s}\n`);

// Set the fields that come from the request and the curriculum file, not from the AI.
function pinMeta(a, ctx) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return a;
  const out = { type: ctx.type, title: a.title, grade: ctx.grade, unit: ctx.unit, topic: ctx.topic.split(/\s+/).slice(0, 15).join(' ') };
  out.ngss = ctx.ngssChoices.includes(a.ngss) ? a.ngss : ctx.ngssChoices[0];
  for (const [k, v] of Object.entries(a)) if (!(k in out) && k !== 'estimated_minutes') out[k] = v;
  if (Number.isInteger(a.estimated_minutes)) out.estimated_minutes = a.estimated_minutes;
  return out;
}

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

// Keep critic findings that point at a real AI-written field and quote words that are in it.
export function cleanFindings(raw, a) {
  if (!Array.isArray(raw)) throw new Error('critic output is not a JSON array');
  const kept = [];
  for (const f of raw) {
    if (!f || typeof f.field !== 'string') continue;
    const field = f.field.replace(/^\$\.?/, '').trim();
    if (META.has(field)) continue;
    const text = getPath(a, field);
    if (typeof text !== 'string') {
      log(`  critic finding dropped (no such field): ${field}`);
      continue;
    }
    const quote = typeof f.quote === 'string' ? f.quote : '';
    if (quote && !norm(text).includes(norm(quote))) {
      log(`  critic finding dropped (quote not in field): ${field}: "${quote}"`);
      continue;
    }
    kept.push({ field, quote: quote || text, tell: String(f.tell || 'AI prose'), fix: f.fix ? String(f.fix) : '' });
  }
  return kept;
}

function runCritic(a) {
  const { system, user } = criticPrompt(a);
  let lastErr;
  for (let i = 0; i < 2; i++) {
    try {
      return cleanFindings(extractJson(criticCall(system, user), 'array'), a);
    } catch (e) {
      lastErr = e;
      log(`  critic output unusable (${e.message}); asking again`);
    }
  }
  throw new Error(`the critic did not return a findings list: ${lastErr.message}`);
}

// Validation errors that name one existing text field can be fixed field by field.
function errorPath(e) {
  const m = e.match(/^([^:]+): (\d+ (words|sentences), over the cap|must match one of the choices)/);
  return m ? m[1] : null;
}

function check(a, tells, { critic = true } = {}) {
  const errors = validate(a);
  const hits = flagAssignment(a, tells).filter((h) => !META.has(h.path));
  // Only call the critic on a draft that passes the cheap checks; it would be rewritten anyway.
  const findings = critic && errors.length === 0 && hits.length === 0 ? runCritic(a) : [];
  return { errors, hits, findings };
}

function problemList({ errors, hits, findings }) {
  return [
    ...errors.map((e) => `rule: ${e}`),
    ...hits.map((h) => `AI tell: ${formatHit(h)}`),
    ...findings.map((f) => `AI prose: ${f.field}: "${f.quote}" (${f.tell})${f.fix ? ` suggested: ${f.fix}` : ''}`),
  ];
}

function parseDraft(text) {
  return extractJson(text, 'object');
}

// Apply a rewrite. A full assignment replaces the draft; a {path: text} map patches it.
export function applyRewrite(a, out) {
  if (out && typeof out === 'object' && !Array.isArray(out) && 'type' in out && ('questions' in out || 'procedure' in out || 'sample' in out))
    return structuredClone(out);
  const map = out && typeof out.fixes === 'object' && out.fixes ? out.fixes : out;
  const next = structuredClone(a);
  for (const [path, text] of Object.entries(map || {})) {
    if (typeof text === 'string') setPath(next, path, text);
  }
  return next;
}

export async function generate(request, outdir) {
  const ctx = parseRequest(request);
  const tells = loadTells();
  log(`request: grade ${ctx.grade} ${ctx.type} on "${ctx.topic}" -> unit "${ctx.unit}" (${ctx.ngssChoices.join(', ')})`);
  if (!ctx.matched) log(`  no unit topic matched "${ctx.topic}"; using ${ctx.unit}`);

  let a = null;
  let raw = '';
  let result = null;
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    // Write: first draft, a full rewrite when the shape is broken, or a field rewrite.
    if (round === 1) {
      log(`round ${round}: writing the first draft`);
      const p = draftPrompt(ctx);
      raw = writeCall(p.system, p.user);
    } else {
      const problems = problemList(result);
      const paths = new Set([
        ...result.hits.map((h) => h.path),
        ...result.findings.map((f) => f.field),
        ...result.errors.map(errorPath),
      ]);
      const fieldFixable = a && !paths.has(null) && [...paths].every((p) => typeof getPath(a, p) === 'string');
      if (fieldFixable) {
        // Send just the flagged fields; add the answer of any flagged choice so they stay in step.
        const fields = {};
        for (const p of paths) {
          fields[p] = getPath(a, p);
          const m = p.match(/^(questions\[\d+\])\.(choices\[\d+\]|answer)$/);
          if (m) fields[`${m[1]}.answer`] = getPath(a, `${m[1]}.answer`);
        }
        log(`round ${round}: rewriting ${Object.keys(fields).length} flagged field(s)`);
        const p = fieldRewritePrompt(ctx, a, fields, problems);
        raw = writeCall(p.system, p.user);
      } else {
        log(`round ${round}: rewriting the whole draft (its shape was wrong)`);
        const p = fullRewritePrompt(ctx, a || raw, problems);
        raw = writeCall(p.system, p.user);
      }
    }

    // Parse.
    let out;
    try {
      out = parseDraft(raw);
    } catch (e) {
      result = { errors: [`(root): the AI output was not a JSON object (${e.message})`], hits: [], findings: [] };
      log(`round ${round}: ${result.errors[0]}`);
      a = null;
      continue;
    }
    a = pinMeta(round === 1 || !a ? out : applyRewrite(a, out), ctx);

    // Check: validator, word-list flagger, then the critic.
    result = check(a, tells);
    const n = result.errors.length + result.hits.length + result.findings.length;
    log(`round ${round}: ${result.errors.length} rule problem(s), ${result.hits.length} word-list hit(s), ${result.findings.length} critic finding(s)`);
    for (const p of problemList(result)) log(`  ${p}`);
    if (n === 0) {
      const files = renderAll(a);
      mkdirSync(outdir, { recursive: true });
      const written = [join(outdir, 'assignment.json')];
      writeFileSync(written[0], `${JSON.stringify(a, null, 2)}\n`);
      for (const [name, content] of Object.entries(files)) {
        writeFileSync(join(outdir, name), content);
        written.push(join(outdir, name));
      }
      console.log(`wrote ${written.join(', ')} (clean in round ${round})`);
      return 0;
    }
  }

  const prose = result.hits.length + result.findings.length > 0;
  console.log(prose ? `failed: AI prose remained after ${MAX_ROUNDS} rounds` : `failed: the assignment still broke the field rules after ${MAX_ROUNDS} rounds`);
  for (const p of problemList(result)) console.log(`  ${p}`);
  if (existsSync(outdir)) log(`no files were written to ${outdir}`);
  return 1;
}

