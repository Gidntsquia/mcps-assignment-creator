// Works out grade, type, topic, unit and candidate NGSS codes from a teacher request
// such as "grade 7 lab on cell membranes".
import { loadCurriculum } from './policy.mjs';

const TYPE_WORDS = [
  ['cer', /\b(cer|claim[- ]evidence[- ]reasoning|claim,? evidence,? (and )?reasoning)\b/i],
  ['lab', /\b(lab|labs|investigation|experiment)\b/i],
  ['quiz', /\b(quiz|test|assessment|check[- ]in)\b/i],
  ['worksheet', /\b(worksheet|practice|homework|review sheet)\b/i],
];

const STOP = new Set(
  'a an the on about of for and or to in with grade th 6th 7th 8th 6 7 8 why how what does do is are has have its it lab quiz worksheet cer task test practice homework investigation experiment assessment students class science make write create'.split(
    ' ',
  ),
);

function stem(w) {
  return w.replace(/'s$/, '').replace(/(ies)$/, 'y').replace(/(es|s)$/, '');
}
export function tokens(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9' -]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem)
    .filter((w) => w.length > 1);
}

export function parseRequest(request, curriculum = loadCurriculum()) {
  const req = String(request || '').trim();
  if (!req) throw new Error('empty request');
  const gm = req.match(/\bgrade\s*([678])\b/i) || req.match(/\b([678])(?:th)?[- ]grade\b/i) || req.match(/\b([678])th\b/i);
  const type = (TYPE_WORDS.find(([, re]) => re.test(req)) || ['worksheet'])[0];
  const topicMatch = req.match(/\b(?:on|about|covering)\s+(.+)$/i);
  let topic = topicMatch ? topicMatch[1] : req.replace(/\bgrade\s*[678]\b/i, '').replace(TYPE_WORDS.find(([t]) => t === type)[1], '');
  topic = topic.trim().replace(/[.?!]+$/, '') || req;

  const want = tokens(topic);
  const grades = gm ? [gm[1]] : Object.keys(curriculum.grades);
  let best = null;
  for (const g of grades) {
    for (const u of curriculum.grades[g].units) {
      let score = 0;
      for (const t of u.topics) {
        const tt = tokens(t);
        const hit = tt.filter((w) => want.includes(w)).length;
        if (hit) score += hit === tt.length ? 3 * hit : hit;
      }
      score += tokens(u.name).filter((w) => want.includes(w)).length;
      if (!best || score > best.score) best = { grade: g, unit: u, score };
    }
  }
  if (!gm && best.score === 0) throw new Error(`could not tell the grade from "${req}"; say grade 6, 7 or 8`);
  return {
    request: req,
    grade: best.grade,
    type,
    topic,
    unit: best.unit.name,
    unitNumber: best.unit.number,
    unitTopics: best.unit.topics,
    ngssChoices: best.unit.ngss,
    matched: best.score > 0,
  };
}
