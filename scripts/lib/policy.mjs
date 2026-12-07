// MCPS policy lookups: grading category and estimated time, from data/mcps-policy.json.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POLICY_PATH = fileURLToPath(new URL('../../data/mcps-policy.json', import.meta.url));
const CURRICULUM_PATH = fileURLToPath(new URL('../../data/curriculum.json', import.meta.url));

export function loadPolicy() {
  return JSON.parse(readFileSync(POLICY_PATH, 'utf8'));
}
export function loadCurriculum() {
  return JSON.parse(readFileSync(CURRICULUM_PATH, 'utf8'));
}

// The two secondary grading categories come from rule "grading-categories"
// (All Tasks: tests, projects, essays; Practice/Preparation: homework, in-class practice).
// A worksheet is practice; labs, quizzes and CER tasks are graded tasks.
export function gradingCategory(type, policy = loadPolicy()) {
  const rule = policy.rules.find((r) => r.id === 'grading-categories');
  if (!rule) throw new Error('data/mcps-policy.json has no grading-categories rule');
  return type === 'worksheet' ? 'Practice/Preparation' : 'All Tasks';
}

// Rules shown on the teacher page, by category.
export function policyNotes(type, policy = loadPolicy()) {
  const ids = type === 'worksheet' ? ['practice-homework-cap', 'practice-completion'] : ['single-assignment-cap', 'reassessment'];
  return ids.map((id) => policy.rules.find((r) => r.id === id)).filter(Boolean);
}

// A homework minute limit is used only when the policy file records one (limit_minutes on a
// homework rule). None was found on an MCPS page, so today no cap applies.
export function homeworkLimit(policy = loadPolicy()) {
  const limits = policy.rules.filter((r) => r.topic === 'homework' && Number.isInteger(r.limit_minutes)).map((r) => r.limit_minutes);
  return limits.length ? Math.min(...limits) : null;
}

function round5(n) {
  return Math.max(5, Math.round(n / 5) * 5);
}

export function estimateMinutes(a, policy = loadPolicy()) {
  if (Number.isInteger(a.estimated_minutes)) return a.estimated_minutes;
  let m;
  const qs = Array.isArray(a.questions) ? a.questions : [];
  if (a.type === 'worksheet') m = 3 + qs.reduce((s, q) => s + (q.choices ? 1.5 : 3), 0);
  else if (a.type === 'quiz') m = 2 + qs.reduce((s, q) => s + (q.choices ? 1.5 : 4), 0);
  else if (a.type === 'lab') m = 10 + 3 * (a.procedure?.length || 0) + 4 * (a.analysis?.length || 0);
  else m = 25 + (a.data ? 5 : 0);
  m = round5(m);
  const limit = homeworkLimit(policy);
  if (limit && a.type === 'worksheet') m = Math.min(m, limit);
  return m;
}

export function unitLabel(a, curriculum = loadCurriculum()) {
  const g = curriculum.grades[String(a.grade)];
  const u = g?.units.find((x) => x.name.toLowerCase() === String(a.unit).toLowerCase());
  return u ? `Grade ${a.grade}, Unit ${u.number}: ${u.name}` : `Grade ${a.grade}: ${a.unit}`;
}
