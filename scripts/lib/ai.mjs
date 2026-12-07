// The one adapter every AI call goes through.
//
// Two kinds of call:
//   write(prompt)          - first draft and rewrites; returns the model's text (JSON expected)
//   critic(prompt, system) - the AI prose checker; returns the model's text (a JSON array expected)
//
// Test overrides (no AI, no network):
//   MCPS_GENERATE_CMD  replaces every write call. Runs in bash, prompt on stdin, JSON on stdout.
//   MCPS_CRITIC_CMD    replaces the critic. Runs in bash, prompt on stdin, prints a JSON array.
//
// Which AI: MCPS_AI picks the adapter. Default "claude" uses the `claude` command-line tool,
// which runs on the user's own Claude subscription (no API key).
//
// ---- Gemini (not built) ----
// MCPS gives teachers Gemini, so the end product should call Gemini on the teacher's own
// account. To add it, fill in ADAPTERS.gemini below with a function of the same shape as
// ADAPTERS.claude: take (prompt, { system }) and return the model's reply text, or throw an
// Error with a short reason. Nothing else in the project needs to change; select it with
// MCPS_AI=gemini.

import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const TIMEOUT_MS = Number(process.env.MCPS_AI_TIMEOUT_MS) || 10 * 60 * 1000;

function runShell(cmd, input) {
  const r = spawnSync("bash", ["-c", cmd], { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT_MS });
  if (r.error) throw new Error(`command failed to start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`command exited ${r.status}: ${(r.stderr || "").trim().slice(0, 400)}`);
  return r.stdout;
}

export const ADAPTERS = {
  claude(prompt, { system } = {}) {
    const args = ["-p", "--output-format", "text", "--tools", "", "--no-session-persistence"];
    if (system) args.push("--system-prompt", system);
    if (process.env.MCPS_CLAUDE_MODEL) args.push("--model", process.env.MCPS_CLAUDE_MODEL);
    // Run outside the project so the call sees only the prompt, not this repo's files.
    const r = spawnSync("claude", args, {
      input: prompt,
      encoding: "utf8",
      cwd: tmpdir(),
      maxBuffer: 64 * 1024 * 1024,
      timeout: TIMEOUT_MS
    });
    if (r.error) {
      if (r.error.code === "ENOENT") throw new Error("the `claude` command was not found; install Claude Code and log in");
      throw new Error(`claude failed: ${r.error.message}`);
    }
    if (r.status !== 0) throw new Error(`claude exited ${r.status}: ${(r.stderr || r.stdout || "").trim().slice(0, 400)}`);
    return r.stdout;
  },

  // Documented seam only. See the note at the top of this file.
  gemini() {
    throw new Error("the Gemini adapter is not built yet; see the note in scripts/lib/ai.mjs");
  }
};

function adapter() {
  const name = process.env.MCPS_AI || "claude";
  const fn = ADAPTERS[name];
  if (!fn) throw new Error(`unknown MCPS_AI "${name}"; choose one of: ${Object.keys(ADAPTERS).join(", ")}`);
  return fn;
}

export function write(prompt) {
  if (process.env.MCPS_GENERATE_CMD) return runShell(process.env.MCPS_GENERATE_CMD, prompt);
  return adapter()(prompt, { system: "You write middle school science assignments as JSON only. Output one JSON value and nothing else." });
}

export function critic(prompt, system) {
  if (process.env.MCPS_CRITIC_CMD) return runShell(process.env.MCPS_CRITIC_CMD, prompt);
  return adapter()(prompt, { system });
}

// Pull the first JSON object or array out of a model reply (it may wrap it in a code fence).
export function extractJson(text, kind = "object") {
  const open = kind === "array" ? "[" : "{";
  const close = kind === "array" ? "]" : "}";
  const s = String(text).replace(/```(?:json)?/g, "");
  const start = s.indexOf(open);
  const end = s.lastIndexOf(close);
  if (start < 0 || end < start) throw new Error(`no JSON ${kind} in the reply`);
  return JSON.parse(s.slice(start, end + 1));
}
