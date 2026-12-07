#!/usr/bin/env node
// The driver. Usage: node scripts/generate.mjs "<request>" <outdir>   (scripts/generate.sh wraps this)
//
// 1. Work out grade, unit, NGSS code and type from the request and data/curriculum.json.
// 2. Ask the AI for the assignment as JSON fields only.
// 3. Run the validator and the word-list flagger.
// 4. Run the critic (the ai-prose-checker agent).
// 5. If anything is flagged, send just the flagged fields and findings back for a rewrite; go to 3.
// At most 3 rounds. Clean: write the five files and print one line. Still flagged: write nothing, exit 1.
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseRequest } from "./lib/request.mjs";
import { validate, aiFields, getPath, setPath, TYPES } from "./lib/schema.mjs";
import { flagAssignment } from "./lib/tells.mjs";
import { renderAll, OUTPUT_FILES } from "./lib/render.mjs";
import * as ai from "./lib/ai.mjs";
import { writerSystem, draftPrompt, rewritePrompt, repairPrompt, criticSystem, criticPrompt } from "./lib/prompts.mjs";

export const MAX_ROUNDS = 3;
const log = (m) => process.stderr.write(`${m}\n`);
const norm = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

function parseAssignment(text, ctx) {
  const a = ai.extractJson(text, "object");
  // The data files, not the AI, decide these.
  a.type = ctx.type;
  a.grade = ctx.grade;
  a.unit = ctx.unit;
  a.standard = ctx.standard;
  if (typeof a.estimated_minutes === "string" && /^\d+$/.test(a.estimated_minutes.trim())) a.estimated_minutes = Number(a.estimated_minutes);
  return a;
}

// Critic findings, kept only when the quoted words are really in the named field (or in some field).
function runCritic(ctx, a) {
  const fields = aiFields(a);
  let raw;
  let list;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      raw = ai.critic(criticSystem(), criticPrompt(ctx, fields));
      list = ai.extractJson(raw, "array");
      break;
    } catch (e) {
      if (attempt === 2) throw new Error(`the critic gave no usable answer: ${e.message}`);
      log(`  critic reply not usable (${e.message}); asking again`);
    }
  }
  const out = [];
  for (const f of list) {
    if (!f || typeof f !== "object") continue;
    const quote = String(f.quote ?? f.text ?? "").trim();
    const tell = String(f.tell ?? f.reason ?? "AI prose").trim();
    let path = String(f.field ?? f.path ?? "").trim();
    const named = fields.find((x) => x.path === path);
    if (!quote) {
      if (named) out.push({ path, match: named.text.slice(0, 60), label: tell, tell, source: "critic" });
      continue;
    }
    if (!(named && norm(named.text).includes(norm(quote)))) {
      const other = fields.find((x) => norm(x.text).includes(norm(quote)));
      if (!other) {
        log(`  critic quote not found in the assignment, ignored: "${quote}"`);
        continue;
      }
      path = other.path;
    }
    out.push({ path, match: quote, label: tell, tell, source: "critic" });
  }
  return out;
}

function check(ctx, a) {
  const errors = validate(a);
  const hits = flagAssignment(a).map((h) => ({ ...h, source: "word list" }));
  const findings = runCritic(ctx, a);
  return { errors, prose: [...hits, ...findings] };
}

// Group problems by string field. Errors that are not about a single string field are structural.
function groupProblems(a, { errors, prose }) {
  const byPath = new Map();
  const structural = [];
  const add = (path, p) => {
    if (!byPath.has(path)) byPath.set(path, { path, text: getPath(a, path), problems: [] });
    byPath.get(path).problems.push(p);
  };
  for (const e of errors) {
    if (typeof getPath(a, e.path) === "string" && /words; the cap|sentences; the cap|start with the text/.test(e.message)) add(e.path, `${e.message}`);
    else structural.push(`${e.path}: ${e.message}`);
  }
  for (const h of prose) add(h.path, `"${h.match}" is an AI tell (${h.label}${h.source === "critic" ? ", found by the prose checker" : ""})`);
  return { fields: [...byPath.values()], structural };
}

function applyRewrite(a, text, ctx) {
  const v = ai.extractJson(text, "object");
  if (TYPES.includes(v.type) || v.items || v.steps || v.sample) return parseAssignment(text, ctx); // a whole assignment came back
  const patches = v.fields && typeof v.fields === "object" ? v.fields : v;
  let n = 0;
  for (const [path, value] of Object.entries(patches)) if (typeof value === "string" && setPath(a, path, value.trim())) n++;
  if (!n) throw new Error("the rewrite did not change any flagged field");
  return a;
}

const summarize = (r) => [
  ...r.prose.map((h) => `${h.path}: "${h.match}" (${h.label}${h.source === "critic" ? ", prose checker" : ""})`),
  ...r.errors.map((e) => `${e.path}: ${e.message}`)
];

export async function main(argv) {
  const [request, outdir] = argv;
  if (!request || !outdir) {
    console.error('usage: scripts/generate.sh "<request>" <outdir>');
    return 2;
  }
  let ctx;
  try {
    ctx = parseRequest(request);
  } catch (e) {
    console.log(`failed: ${e.message}`);
    return 1;
  }
  log(`request: grade ${ctx.grade} ${ctx.type} on "${ctx.topic}" | unit: ${ctx.unit} | standard: ${ctx.standard}`);

  let a = null;
  let lastReply = "";
  let result = null;
  let pending = null; // what to send next round
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    try {
      if (round === 1 || !a) {
        log(`round ${round}: writing the ${round === 1 ? "first draft" : "assignment again"}`);
        const prompt = round === 1 ? draftPrompt(ctx) : repairPrompt(ctx, lastReply, pending?.structural || ["not usable JSON"]);
        lastReply = ai.write(writerSystem(), prompt);
        a = parseAssignment(lastReply, ctx);
      } else if (pending.structural.length) {
        log(`round ${round}: asking for the whole assignment again (${pending.structural.length} format problems)`);
        lastReply = ai.write(writerSystem(), repairPrompt(ctx, JSON.stringify(a, null, 2), [...pending.structural, ...pending.fields.flatMap((f) => f.problems.map((p) => `${f.path}: ${p}`))]));
        a = parseAssignment(lastReply, ctx);
      } else {
        log(`round ${round}: rewriting ${pending.fields.length} flagged field(s)`);
        lastReply = ai.write(writerSystem(), rewritePrompt(ctx, pending.fields));
        a = applyRewrite(a, lastReply, ctx);
      }
    } catch (e) {
      if (/could not run|exited with status|not built|unknown MCPS_AI_PROVIDER/.test(e.message)) {
        console.log(`failed: ${e.message}`);
        return 1;
      }
      log(`  reply not usable: ${e.message}`);
      if (!a || !result) {
        // Nothing usable yet: ask for the whole assignment next round.
        a = null;
        result = { errors: [{ path: "(root)", message: `reply not usable: ${e.message}` }], prose: [] };
        pending = { fields: [], structural: [`reply not usable: ${e.message}`] };
      }
      // Otherwise keep the last good draft and its findings and try the same fix again.
      continue;
    }

    log(`round ${round}: checking (validator, word list, prose checker)`);
    try {
      result = check(ctx, a);
    } catch (e) {
      console.log(`failed: ${e.message}`);
      return 1;
    }
    if (!result.errors.length && !result.prose.length) {
      const tmp = mkdtempSync(join(tmpdir(), "mcps-"));
      try {
        writeFileSync(join(tmp, "assignment.json"), JSON.stringify(a, null, 2) + "\n");
        renderAll(a, tmp);
        mkdirSync(outdir, { recursive: true });
        const files = ["assignment.json", ...OUTPUT_FILES].map((f) => {
          copyFileSync(join(tmp, f), join(outdir, f));
          return join(outdir, f);
        });
        console.log(`wrote ${files.join(" ")} (clean in round ${round})`);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
      return 0;
    }
    log(`  flagged: ${result.prose.length} AI tell(s), ${result.errors.length} format problem(s)`);
    for (const line of summarize(result)) log(`    ${line}`);
    pending = groupProblems(a, result);
  }

  const lines = result ? summarize(result) : ["no usable reply"];
  const proseLeft = result && result.prose.length;
  console.log(proseLeft ? `failed: AI prose remained after ${MAX_ROUNDS} rounds` : `failed: the assignment still broke the format rules after ${MAX_ROUNDS} rounds`);
  for (const l of lines) console.log(`- ${l}`);
  return 1;
}

process.exitCode = await main(process.argv.slice(2));
