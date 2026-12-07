// MCPS grading and homework rules from data/mcps-policy.json, applied to an assignment.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const POLICY_PATH = fileURLToPath(new URL("../../data/mcps-policy.json", import.meta.url));
export const policy = JSON.parse(readFileSync(POLICY_PATH, "utf8"));

export function rule(id) {
  return policy.rules.find((r) => r.id === id);
}

// MCPS secondary grading has two categories (rule grading-categories).
// Practice work such as a worksheet goes in Practice/Preparation; labs, quizzes and
// CER writing tasks are graded tasks and go in All Tasks.
export function gradingCategory(type) {
  return type === "worksheet" ? "Practice/Preparation" : "All Tasks";
}

// The MCPS rule shown under the category on the teacher page.
export function categoryRule(category) {
  return category === "Practice/Preparation" ? rule("grading-homework-weight") : rule("grading-single-assignment-cap");
}

// Time ranges by type, in minutes. A homework rule may carry max_minutes; when the policy
// file records one, worksheets (the type sent home) are kept at or under it. No MCPS page
// found during lookup gives such a number, so today no rule carries it.
const RANGES = { worksheet: [10, 40], quiz: [10, 45], lab: [30, 90], cer: [15, 45] };

export function homeworkLimit() {
  const limits = policy.rules.filter((r) => r.topic === "homework" && Number.isInteger(r.max_minutes));
  return limits.length ? Math.min(...limits.map((r) => r.max_minutes)) : null;
}

export function minutesRange(type) {
  const [lo, hi] = RANGES[type];
  const lim = type === "worksheet" ? homeworkLimit() : null;
  return lim ? [Math.min(lo, lim), Math.min(hi, lim)] : [lo, hi];
}

export function clampMinutes(type, n) {
  const [lo, hi] = minutesRange(type);
  const v = Number.isInteger(n) ? n : Math.round(Number(n)) || lo;
  return Math.max(lo, Math.min(hi, v));
}
