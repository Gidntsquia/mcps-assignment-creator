// The one adapter every AI call goes through.
//
// Two kinds of call:
//   write(system, prompt)  -> text (assignment JSON, first draft or rewrite)
//   critic(system, prompt) -> text (a JSON array of findings)
//
// Test overrides (no AI, no network):
//   MCPS_GENERATE_CMD  replaces every writing call. Gets the prompt on stdin, prints assignment JSON.
//   MCPS_CRITIC_CMD    replaces the critic. Gets the prompt on stdin, prints a JSON array ([] = clean).
//
// Provider: MCPS_AI_PROVIDER (default "claude").
//   claude  runs `claude -p` on the user's own Claude subscription. No API key.
//           MCPS_CLAUDE_MODEL picks a model (for example "sonnet"); unset uses the account default.
//   gemini  NOT BUILT. This is the place for the MCPS version: MCPS gives staff Gemini, so the
//           end product would call Gemini on the teacher's own Google account here (for example
//           the Gemini CLI in non-interactive mode, `gemini -p`). Write a function with the same
//           shape as claudeCall below and add it to PROVIDERS.
import { spawnSync } from "node:child_process";
import { ROOT } from "./schema.mjs";

const TIMEOUT_MS = Number(process.env.MCPS_AI_TIMEOUT_MS || 600000);

function run(cmd, args, input, label) {
  const r = spawnSync(cmd, args, { input, encoding: "utf8", cwd: ROOT, timeout: TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024 });
  // A command that ignores stdin (such as `echo []`) can close the pipe early; that is fine.
  if (r.error && r.error.code !== "EPIPE") throw new Error(`${label} could not run: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${label} exited with status ${r.status}: ${(r.stderr || r.stdout || "").trim().slice(0, 500)}`);
  return r.stdout;
}

const shell = (cmd, input, label) => run("bash", ["-c", cmd], input, label);

function claudeCall(system, prompt) {
  const args = ["-p", "--system-prompt", system, "--tools", "", "--no-session-persistence", "--output-format", "text"];
  if (process.env.MCPS_CLAUDE_MODEL) args.push("--model", process.env.MCPS_CLAUDE_MODEL);
  return run("claude", args, prompt, "claude -p");
}

function geminiCall() {
  throw new Error("the Gemini adapter is not built yet; see the note at the top of scripts/lib/ai.mjs");
}

const PROVIDERS = { claude: claudeCall, gemini: geminiCall };

function provider() {
  const name = process.env.MCPS_AI_PROVIDER || "claude";
  const fn = PROVIDERS[name];
  if (!fn) throw new Error(`unknown MCPS_AI_PROVIDER "${name}"; use one of ${Object.keys(PROVIDERS).join(", ")}`);
  return fn;
}

export function write(system, prompt) {
  if (process.env.MCPS_GENERATE_CMD) return shell(process.env.MCPS_GENERATE_CMD, `${system}\n\n${prompt}`, "MCPS_GENERATE_CMD");
  return provider()(system, prompt);
}

export function critic(system, prompt) {
  if (process.env.MCPS_CRITIC_CMD) return shell(process.env.MCPS_CRITIC_CMD, `${system}\n\n${prompt}`, "MCPS_CRITIC_CMD");
  return provider()(system, prompt);
}

// Pulls the first JSON value of the wanted kind out of a model reply (handles ``` fences and stray text).
export function extractJson(text, kind = "object") {
  const s = String(text || "");
  const open = kind === "array" ? "[" : "{";
  const close = kind === "array" ? "]" : "}";
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = fenced ? [fenced[1], s] : [s];
  for (const c of candidates) {
    const t = c.trim();
    try {
      const v = JSON.parse(t);
      if (kind === "array" ? Array.isArray(v) : v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch {}
    // Scan for a balanced block.
    for (let start = t.indexOf(open); start !== -1; start = t.indexOf(open, start + 1)) {
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (let i = start; i < t.length; i++) {
        const ch = t[i];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === "\\") esc = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === open) depth++;
        else if (ch === close && --depth === 0) {
          try {
            return JSON.parse(t.slice(start, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  throw new Error(`no JSON ${kind} found in the reply`);
}
