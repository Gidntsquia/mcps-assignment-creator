// Works out grade, unit, NGSS code and assignment type from a teacher's request,
// using data/curriculum.json. No AI call.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CURRICULUM_PATH = fileURLToPath(new URL("../../data/curriculum.json", import.meta.url));
export const curriculum = JSON.parse(readFileSync(CURRICULUM_PATH, "utf8"));

const TYPE_WORDS = [
  ["lab", /\b(lab|labs|laboratory|investigation|experiment)\b/i],
  ["quiz", /\b(quiz|quizzes|test|assessment|exam)\b/i],
  ["cer", /\b(cer|claim[- ,]+evidence|claim)\b/i],
  ["worksheet", /\b(worksheet|practice|homework|review sheet|classwork)\b/i]
];

const STOP = new Set(
  "a an the of on in about for and or to with is are what why how does do grade th 6th 7th 8th sixth seventh eighth 6 7 8 make write create me please task lab labs quiz worksheet cer practice investigation assessment test homework sheet science middle school mcps level unit".split(
    " "
  )
);

function stem(w) {
  w = w.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 3 && w.endsWith("es") && /(ses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

function tokens(s) {
  return String(s)
    .split(/[^A-Za-z0-9']+/)
    .map((w) => w.replace(/'s$/, ""))
    .filter((w) => w && !STOP.has(w.toLowerCase()))
    .map(stem)
    .filter((w) => w.length > 1);
}

// Score how well a topic matches some text: whole-phrase hits count most.
function score(topicToks, topicText, fields) {
  let s = 0;
  const hay = fields.join(" | ").toLowerCase();
  const hayToks = new Set(tokens(hay));
  for (const t of topicToks) if (hayToks.has(t)) s += 1;
  for (const f of fields) {
    const ft = tokens(f).join(" ");
    if (ft && ` ${topicToks.join(" ")} `.includes(` ${ft} `)) s += 2 * ft.split(" ").length;
  }
  if (topicText && hay.includes(topicText.toLowerCase())) s += 2;
  return s;
}

export function detectType(request) {
  for (const [type, re] of TYPE_WORDS) if (re.test(request)) return type;
  return "worksheet";
}

export function detectGrade(request) {
  const m =
    request.match(/\bgrade\s*(6|7|8)\b/i) ||
    request.match(/\b(6|7|8)(?:th)?[\s-]*grade\b/i) ||
    request.match(/\b(sixth|seventh|eighth)\b/i);
  if (!m) return null;
  return { sixth: "6", seventh: "7", eighth: "8" }[m[1].toLowerCase()] || m[1];
}

export function detectTopic(request) {
  const m = request.match(/\b(?:on|about|covering|for)\s+(.+)$/i);
  let topic = m ? m[1] : request;
  topic = topic
    .replace(/\b(grade\s*[678]|[678](th)?\s*grade|sixth|seventh|eighth)\b/gi, " ")
    .replace(/\b(lab|quiz|worksheet|cer|task|investigation|assessment|test|practice|homework)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return topic || request.trim();
}

// Returns { grade, type, topic, unit, standard, standardTitle, sourceUrl, course }.
export function resolveRequest(request) {
  const type = detectType(request);
  const topic = detectTopic(request);
  const topicToks = tokens(topic);
  const asked = detectGrade(request);
  const grades = asked ? [asked] : ["6", "7", "8"];

  let best = null;
  for (const g of grades) {
    for (const u of curriculum.grades[g].units) {
      const s = score(topicToks, topic, [u.name, ...u.topics]);
      if (!best || s > best.s) best = { s, g, u };
    }
  }
  const grade = best.g;
  const unit = best.u;

  let code = unit.ngss[0];
  let codeScore = -1;
  for (const c of unit.ngss) {
    const title = curriculum.ngss_titles[c] || "";
    // Engineering codes only win when the topic is about design.
    const penalty = c.startsWith("MS-ETS") ? 0.5 : 0;
    const s = score(topicToks, topic, [title]) - penalty;
    if (s > codeScore) {
      codeScore = s;
      code = c;
    }
  }
  return {
    grade: Number(grade),
    type,
    topic,
    unit: unit.name,
    unitTopics: unit.topics,
    standard: code,
    standardTitle: curriculum.ngss_titles[code] || "",
    course: curriculum.grades[grade].course,
    sourceUrl: curriculum.grades[grade].source_url || curriculum.source_url,
    matched: best.s > 0
  };
}
