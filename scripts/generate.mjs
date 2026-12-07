#!/usr/bin/env node
// The driver behind scripts/generate.sh. Usage: node scripts/generate.mjs "<request>" <outdir>
//
// 1. Work out grade, unit, NGSS code and type from the request and data/curriculum.json.
// 2. Ask the AI for the assignment as JSON fields only.
// 3. Run the validator and the word-list flagger.
// 4. Run the AI prose checker (critic).
// 5. If anything is flagged, send just the flagged fields and findings back for a rewrite,
//    then go to 3. At most 3 rounds.
// Clean: write the five files and print one line naming them, exit 0.
// Still flagged after round 3: write nothing, print the failure line and what is still
// flagged, exit 1.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolveRequest } from "./lib/curriculum.mjs";
import { gradingCategory, clampMinutes } from "./lib/policy.mjs";
import { validate, SCHEMAS } from "./lib/schema.mjs";
import { findTells } from "./lib/tells.mjs";
import { walkStrings, getPath, setPath } from "./lib/text.mjs";
import * as ai from "./lib/ai.mjs";
import { draftPrompt, rewritePrompt, fullRewritePrompt, criticPrompt, criticSystem, META_FIELDS } from "./lib/prompts.mjs";
import { renderAll } from "./lib/render.mjs";

const MAX_ROUNDS = 3;
const log = (msg) => process.stderr.write(`${msg}\n`);

const [request, outdir] = process.argv.slice(2);
if (!request || !outdir) {
  console.error('usage: scripts/generate.sh "<request>" <outdir>');
  process.exit(2);
}

// ---- step 1 ----
const ctx = resolveRequest(request);
ctx.grading_category = gradingCategory(ctx.type);
log(`step 1: grade ${ctx.grade} ${ctx.type} | unit: ${ctx.unit} | standard: ${ctx.standard} | topic: ${ctx.topic}`);
if (!ctx.matched) log(`note: no unit matched "${ctx.topic}" closely; using ${ctx.unit}`);

// Fixed fields come from the request and the data files, not from the AI.
function normalize(a) {
  if (!a || typeof a !== "object" || Array.isArray(a)) return a;
  const topicWords = ctx.topic.split(/\s+/).slice(0, 12).join(" ");
  const out = {
    ...a,
    type: ctx.type,
    grade: ctx.grade,
    unit: ctx.unit,
    standard: ctx.standard,
    topic: topicWords,
    grading_category: ctx.grading_category,
    estimated_minutes: clampMinutes(ctx.type, a.estimated_minutes)
  };
  // Drop top-level fields the template has no place for (an AI "introduction", "notes", ...).
  const allowed = SCHEMAS[ctx.type];
  for (const k of Object.keys(out)) {
    if (!(k in allowed)) {
      log(`  dropped field "${k}" (not part of a ${ctx.type})`);
      delete out[k];
    }
  }
  // Keep the key order of the schema so the JSON reads top to bottom like the page.
  return Object.fromEntries(Object.keys(allowed).filter((k) => k in out).map((k) => [k, out[k]]));
}

function parseAssignment(text) {
  try {
    return { a: ai.extractJson(text, "object") };
  } catch (e) {
    return { a: null, error: `the reply was not a JSON object (${e.message})` };
  }
}

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

function runCritic(a) {
  const system = criticSystem();
  let lastErr;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = ai.critic(criticPrompt(a), system);
      const list = ai.extractJson(raw, "array");
      if (!Array.isArray(list)) throw new Error("not a list");
      // Keep findings that point at a real AI-written field and quote words that are in it.
      const kept = [];
      for (const f of list) {
        if (!f || typeof f.field !== "string") continue;
        const field = f.field.replace(/^\$?\.?/, "");
        if (META_FIELDS.includes(field.split(/[.[]/)[0])) continue;
        const value = getPath(a, field);
        if (typeof value !== "string") continue;
        const quote = String(f.quote || "").trim();
        if (quote && !norm(value).includes(norm(quote))) continue;
        kept.push({ path: field, quote: quote || value, tell: String(f.tell || "AI prose"), fix: f.fix ? String(f.fix) : "" });
      }
      if (kept.length < list.length) log(`  critic: dropped ${list.length - kept.length} finding(s) that did not quote a field`);
      return kept;
    } catch (e) {
      lastErr = e;
      log(`  critic attempt ${attempt} failed: ${e.message}`);
    }
  }
  throw new Error(`the AI prose checker did not return a list of findings (${lastErr.message})`);
}

// One check of a draft. Returns { problems, hits, findings, structural }.
function check(a) {
  const problems = validate(a);
  const hits = findTells(a);
  const strings = new Set(walkStrings(a).map((s) => s.path));
  const structural = problems.some((p) => !strings.has(p.path));
  const findings = structural ? [] : runCritic(a);
  return { problems, hits, findings, structural };
}

function report(r) {
  const lines = [];
  for (const p of r.problems) lines.push(`  ${p.path}: ${p.message} (validator)`);
  for (const h of r.hits) lines.push(`  ${h.path}: "${h.match}" (${h.tell})`);
  for (const f of r.findings) lines.push(`  ${f.path}: "${f.quote}" (${f.tell}, AI prose checker)`);
  return lines;
}

function rewrite(a, r) {
  if (!a || r.structural) {
    const problems = a ? report(r).map((l) => l.trim()) : [r.parseError];
    const prompt = a
      ? fullRewritePrompt(ctx, a, problems)
      : `${draftPrompt(request, ctx)}\n\nYour last reply could not be used: ${r.parseError}. Reply with the JSON object only.`;
    return parseAssignment(ai.write(prompt));
  }
  // Group every problem by field and send just those fields back.
  const byField = new Map();
  const add = (path, msg) => {
    if (!byField.has(path)) byField.set(path, { path, value: getPath(a, path), problems: [] });
    byField.get(path).problems.push(msg);
  };
  for (const p of r.problems) add(p.path, `validator: ${p.message}`);
  for (const h of r.hits) add(h.path, `${h.tell}: remove "${h.match}"`);
  for (const f of r.findings) add(f.path, `${f.tell}: "${f.quote}"${f.fix ? ` (one plain option: ${JSON.stringify(f.fix)})` : ""}`);
  const reply = ai.write(rewritePrompt(ctx, [...byField.values()]));
  const parsed = parseAssignment(reply);
  if (!parsed.a) return { a, error: parsed.error };
  // A reply that is a whole assignment replaces the draft; otherwise it is {path: text}.
  if ("type" in parsed.a) return parsed;
  const next = structuredClone(a);
  for (const [path, text] of Object.entries(parsed.a)) {
    if (byField.has(path) && typeof text === "string" && setPath(next, path, text)) continue;
    log(`  ignored rewrite for "${path}"`);
  }
  return { a: next };
}

function fail(lines) {
  console.log(`failed: AI prose remained after ${MAX_ROUNDS} rounds`);
  for (const l of lines) console.log(l);
  process.exit(1);
}

// ---- steps 2 to 5 ----
let draft;
let last = null;
try {
  log("step 2: asking the AI for a first draft");
  draft = parseAssignment(ai.write(draftPrompt(request, ctx)));
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    let r;
    if (!draft.a) {
      r = { problems: [{ path: "(reply)", message: draft.error }], hits: [], findings: [], structural: true, parseError: draft.error };
      log(`round ${round}: ${draft.error}`);
    } else {
      draft.a = normalize(draft.a);
      log(`round ${round}: validator, flagger and AI prose checker`);
      r = check(draft.a);
    }
    last = r;
    const count = r.problems.length + r.hits.length + r.findings.length;
    if (count === 0) {
      mkdirSync(outdir, { recursive: true });
      const jsonPath = join(outdir, "assignment.json");
      writeFileSync(jsonPath, JSON.stringify(draft.a, null, 2) + "\n");
      const files = [jsonPath, ...renderAll(draft.a, outdir)];
      log(`round ${round}: clean`);
      console.log(`wrote ${files.join(", ")}`);
      process.exit(0);
    }
    log(`round ${round}: ${r.problems.length} validator problem(s), ${r.hits.length} word-list hit(s), ${r.findings.length} AI prose finding(s)`);
    for (const l of report(r)) log(l);
    if (round === MAX_ROUNDS) break;
    log(`round ${round}: sending the flagged fields back for a rewrite`);
    const next = rewrite(draft.a, r);
    draft = next.a ? next : { a: null, error: next.error };
  }
} catch (e) {
  console.log(`failed: ${e.message}`);
  process.exit(1);
}
fail(last ? report(last) : []);
