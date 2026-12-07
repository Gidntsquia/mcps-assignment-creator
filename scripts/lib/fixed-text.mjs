// Fixed wording used on every page. The AI never writes these.
// test/fixed-text.test.mjs runs the flagger over all of it.

export const FIXED = {
  nameLine: { name: 'Name', date: 'Date', period: 'Period' },
  directions: {
    worksheet: 'Answer each question. For multiple choice, circle the letter of the best answer. Write other answers in complete sentences.',
    quiz: 'Answer each question on your own. For multiple choice, circle the letter of the best answer. Write other answers in complete sentences.',
    lab: 'Follow the procedure in order. Record your results in the data table. Then answer the analysis questions.',
    cer: 'Read the scenario and the data. Then write a claim, give evidence from the data, and explain your reasoning.',
  },
  headings: {
    directions: 'Directions',
    questions: 'Questions',
    background: 'Background',
    question: 'Question',
    materials: 'Materials',
    safety: 'Safety',
    procedure: 'Procedure',
    dataTable: 'Data Table',
    analysis: 'Analysis Questions',
    scenario: 'Scenario',
    data: 'Data',
    prompt: 'Prompt',
    claim: 'Claim',
    evidence: 'Evidence',
    reasoning: 'Reasoning',
    answerKey: 'Answer Key',
    sample: 'Sample Answer',
    rubric: 'Rubric',
    rubricWritten: 'Rubric for Written Answers',
    teacherInfo: 'Teacher Information',
    policy: 'MCPS Grading Notes',
  },
  teacherTitlePrefix: 'Answer Key: ',
  teacherOnly: 'Teacher copy. Do not hand out.',
  claimHint: 'Write one sentence that answers the prompt.',
  evidenceHint: 'Give data from the scenario or table that supports your claim.',
  reasoningHint: 'Explain how the evidence supports the claim. Use science ideas from class.',
  levelHeader: (n) => `Level ${n}`,
  criterionHeader: 'Criterion',
  box: {
    category: 'Grading category:',
    time: 'Estimated time:',
    unit: 'Unit:',
    standard: 'Standard:',
  },
  minutes: (n) => `${n} minutes`,
  sourceLabel: 'Source:',
};

// Every fixed string, flattened, for the flagger test.
export function allFixedStrings() {
  const out = [];
  const walk = (v) => {
    if (typeof v === 'string') out.push(v);
    else if (typeof v === 'function') out.push(String(v(4)));
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(FIXED);
  return out;
}
