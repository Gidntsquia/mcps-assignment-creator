// Step 1 of the driver: work out grade, type, unit and NGSS code from a teacher's request.
import { loadJson } from "./schema.mjs";

const TYPE_WORDS = [
  ["cer", /\b(cer|c\.e\.r\.?|claim[- ,]+evidence|claim)\b/i],
  ["lab", /\b(lab|labs|investigation|experiment)\b/i],
  ["quiz", /\b(quiz|test|assessment|exam|check[- ]?in)\b/i],
  ["worksheet", /\b(worksheet|practice|homework|review|warm[- ]?up)\b/i]
];

const STOP = new Set(
  "a an the on of and or for to in about with grade th st nd rd lab worksheet quiz test cer task assignment practice homework investigation experiment assessment review why how what does do is are has have make write create my class students science middle school".split(
    " "
  )
);

// Light stemmer so "membranes" matches "membrane" and "phases" matches "phase".
function stem(w) {
  w = w.toLowerCase().replace(/[’']s$/, "");
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && /(ses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}
export const tokens = (s) =>
  String(s)
    .toLowerCase()
    .split(/[^a-z0-9’']+/)
    .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);

function overlap(topicTokens, text) {
  const have = new Set(tokens(text));
  let n = 0;
  for (const t of topicTokens) if (have.has(t)) n++;
  return n;
}

export function parseRequest(request, curriculum = loadJson("data/curriculum.json")) {
  const req = String(request || "").trim();
  if (!req) throw new Error("empty request: say the grade, the type and the topic, for example 'grade 7 lab on cell membranes'");

  const gm = req.match(/\bgrade\s*([678])\b/i) || req.match(/\b([678])(?:th)?[- ]grade\b/i) || req.match(/\b([678])th\b/i);
  let grade = gm ? gm[1] : null;
  if (/\bgrade\s*([0-59]|1[0-2])\b/i.test(req) && !grade) throw new Error("only grades 6, 7 and 8 are supported");

  let type = "worksheet";
  for (const [t, re] of TYPE_WORDS) if (re.test(req)) { type = t; break; }

  const tm = req.match(/\b(?:on|about|covering|for)\s+(.+)$/i);
  let topic = (tm ? tm[1] : req.replace(/\bgrade\s*[678]\b/i, "")).trim().replace(/[.?!]+$/, "");
  const topicTokens = tokens(topic);

  const grades = grade ? [grade] : Object.keys(curriculum.grades);
  const desc = curriculum.ngss_descriptions || {};
  let best = null;
  for (const g of grades) {
    for (const u of curriculum.grades[g].units) {
      const topicScore = Math.max(0, ...u.topics.map((t) => overlap(topicTokens, t)));
      const score =
        3 * topicScore + 2 * overlap(topicTokens, u.name) + overlap(topicTokens, u.topics.join(" ")) + 0.5 * Math.max(0, ...u.ngss.map((c) => overlap(topicTokens, desc[c] || "")));
      if (!best || score > best.score) best = { score, grade: g, unit: u };
    }
  }
  if (!best || best.score === 0) {
    throw new Error(
      `could not match "${topic}" to an MCPS grade ${grade || "6-8"} science unit in data/curriculum.json; name a topic from the curriculum, for example 'grade 7 lab on cell membranes'`
    );
  }
  grade = best.grade;
  const unit = best.unit;
  // Pick the unit's standard whose description best fits the topic; science codes before engineering codes.
  let standard = unit.ngss.find((c) => !c.startsWith("MS-ETS")) || unit.ngss[0];
  let bestCode = -1;
  for (const c of unit.ngss) {
    const s = overlap(topicTokens, desc[c] || "") - (c.startsWith("MS-ETS") ? 0.5 : 0);
    if (s > bestCode) { bestCode = s; standard = c; }
  }
  return { request: req, grade, type, topic, unit: unit.name, unitTopics: unit.topics, standard, standardText: desc[standard] || "" };
}
