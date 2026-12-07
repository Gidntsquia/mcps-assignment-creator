// Fake AI writer for tests. Reads the prompt on stdin, prints JSON.
// FAKE_STATE: a file that counts calls. FAKE_FIRST: file printed on call 1. FAKE_LATER: file printed after.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
readFileSync(0, "utf8");
const state = process.env.FAKE_STATE;
const n = existsSync(state) ? Number(readFileSync(state, "utf8")) + 1 : 1;
writeFileSync(state, String(n));
process.stdout.write(readFileSync(n === 1 ? process.env.FAKE_FIRST : process.env.FAKE_LATER, "utf8"));
