// Fake critic for tests: flags the quote in FAKE_QUOTE when it appears in the prompt, else prints [].
import { readFileSync } from "node:fs";
const prompt = readFileSync(0, "utf8");
const q = process.env.FAKE_QUOTE;
const line = prompt.split("\n").find((l) => q && l.includes(q) && /^[a-z_]+[\w.[\]]*: /.test(l));
process.stdout.write(JSON.stringify(line ? [{ field: line.split(": ")[0], quote: q, tell: "chatty tone" }] : []));
