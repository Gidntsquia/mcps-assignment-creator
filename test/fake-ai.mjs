// Stand-in for the AI in tests. Prompt on stdin.
//   node test/fake-ai.mjs writer <type>   first draft has an AI tell; a rewrite returns the
//                                         fixture's own text for each flagged field
//   node test/fake-ai.mjs critic <file>   first call flags the title, later calls find nothing;
//                                         <file> counts the calls
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const [role, arg] = process.argv.slice(2);
const prompt = readFileSync(0, "utf8");
const fixture = (t) => JSON.parse(readFileSync(new URL(`../fixtures/${t}.json`, import.meta.url), "utf8"));
const get = (o, path) => path.match(/[^.[\]]+/g).reduce((c, p) => c?.[/^\d+$/.test(p) ? Number(p) : p], o);

if (role === "writer") {
  const a = fixture(arg);
  if (prompt.includes("Flagged fields:")) {
    const paths = [...prompt.matchAll(/^- (\S+)\n {2}now:/gm)].map((m) => m[1]);
    console.log(JSON.stringify(Object.fromEntries(paths.map((p) => [p, get(a, p)]))));
  } else {
    a.items[0].question = "Let's delve into it. " + a.items[0].question;
    console.log("Here is the JSON:\n```json\n" + JSON.stringify(a) + "\n```");
  }
} else if (role === "critic") {
  const n = existsSync(arg) ? Number(readFileSync(arg, "utf8")) : 0;
  writeFileSync(arg, String(n + 1));
  if (n === 0) {
    console.log(
      JSON.stringify([
        { field: "title", quote: "Water Cycle", tell: "test finding", fix: "" },
        { field: "items[1].question", quote: "words that are not there", tell: "made up", fix: "" }
      ])
    );
  } else console.log("[]");
}
