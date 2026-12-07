// The one AI adapter. Every AI call in the project goes through writeCall() or criticCall().
//
// Providers (pick with MCPS_AI):
//   claude  (default) runs `claude -p` on the user's own Claude subscription. No API key.
//   gemini  not built yet. This is the seam for the MCPS version, where teachers use the Gemini
//           access MCPS provides. To add it, write a function with the same shape as runClaude()
//           below (system prompt + user text in, model text out) that calls the Gemini command-line
//           tool on the teacher's own sign-in, and add it to PROVIDERS. Do not put API keys in code.
//
// Test overrides (no AI, no network):
//   MCPS_GENERATE_CMD  shell command that replaces every writing call (first draft and rewrites).
//                      It gets the prompt on stdin and prints assignment JSON on stdout.
//   MCPS_CRITIC_CMD    shell command that replaces the critic. It gets the assignment on stdin and
//                      prints a JSON array of findings; [] means clean.
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const TIMEOUT_MS = Number(process.env.MCPS_AI_TIMEOUT_MS || 6 * 60 * 1000);

function runShell(cmd, input) {
  const r = spawnSync('bash', ['-c', cmd], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT_MS });
  if (r.error) throw new Error(`command failed: ${cmd}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`command exited ${r.status}: ${cmd}\n${(r.stderr || '').trim()}`);
  return r.stdout;
}

function runClaude(system, user) {
  const args = ['-p', '--output-format', 'text', '--tools', '', '--no-session-persistence', '--setting-sources', '', '--system-prompt', system];
  if (process.env.MCPS_CLAUDE_MODEL) args.push('--model', process.env.MCPS_CLAUDE_MODEL);
  const r = spawnSync('claude', args, {
    input: user,
    encoding: 'utf8',
    cwd: tmpdir(),
    maxBuffer: 64 * 1024 * 1024,
    timeout: TIMEOUT_MS,
  });
  if (r.error) {
    if (r.error.code === 'ENOENT') throw new Error('the `claude` command was not found; install Claude Code and sign in with `claude`');
    throw new Error(`claude call failed: ${r.error.message}`);
  }
  if (r.status !== 0) throw new Error(`claude exited ${r.status}: ${(r.stderr || r.stdout || '').trim().slice(0, 500)}`);
  return r.stdout;
}

function runGemini() {
  throw new Error('the Gemini adapter is not built yet; see the note at the top of scripts/lib/ai.mjs');
}

const PROVIDERS = { claude: runClaude, gemini: runGemini };

function provider() {
  const name = (process.env.MCPS_AI || 'claude').toLowerCase();
  const fn = PROVIDERS[name];
  if (!fn) throw new Error(`unknown MCPS_AI provider "${name}"; use one of ${Object.keys(PROVIDERS).join(', ')}`);
  return fn;
}

// Writing call: first draft or rewrite. Returns the model's raw text.
export function writeCall(system, user) {
  if (process.env.MCPS_GENERATE_CMD) return runShell(process.env.MCPS_GENERATE_CMD, `${system}\n\n${user}`);
  return provider()(system, user);
}

// Critic call. Returns the model's raw text (a JSON array of findings).
export function criticCall(system, user) {
  if (process.env.MCPS_CRITIC_CMD) return runShell(process.env.MCPS_CRITIC_CMD, user);
  return provider()(system, user);
}

// Pull the first JSON value of the wanted kind out of model text (handles code fences and chatter).
export function extractJson(text, kind = 'object') {
  const open = kind === 'array' ? '[' : '{';
  const close = kind === 'array' ? ']' : '}';
  const t = String(text).replace(/```(?:json)?/g, '');
  const start = t.indexOf(open);
  if (start < 0) throw new Error(`no JSON ${kind} in the AI output`);
  // Walk forward to the matching close bracket, skipping strings.
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  throw new Error(`unfinished JSON ${kind} in the AI output`);
}
