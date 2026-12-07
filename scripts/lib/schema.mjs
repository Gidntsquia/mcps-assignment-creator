// Assignment schema and field caps. The AI writes only the string fields listed here;
// headings, directions and labels live in scripts/lib/fixed-text.mjs.

export const TYPES = ['worksheet', 'lab', 'quiz', 'cer'];

// Word caps ("Looser" limits from the directive). Every string field has a cap.
export const CAPS = {
  prompt: 45, // question or prompt
  choice: 20, // answer choice
  step: 30, // lab procedure step
  rubric: 25, // rubric cell
  answer: 40, // answer-key entry
  scenario: 40, // one scenario field (lab, cer)
  title: 12,
  label: 8, // rubric criterion, short labels
  column: 6, // data table column heading
  cell: 8, // filled data table cell (cer)
  material: 12,
  safety: 25,
  meta: 15, // unit, topic
};
export const MAX_SENTENCES = 3;

const str = (cap) => ({ kind: 'string', cap });
const arr = (item, min, max) => ({ kind: 'array', item, min, max });
const obj = (fields, optional = []) => ({ kind: 'object', fields, optional });

const question = obj(
  { prompt: str(CAPS.prompt), choices: arr(str(CAPS.choice), 2, 5), answer: str(CAPS.answer) },
  ['choices'],
);
const rubricRow = obj({ criterion: str(CAPS.label), levels: arr(str(CAPS.rubric), 4, 4) });

const common = {
  type: { kind: 'enum', values: TYPES },
  title: str(CAPS.title),
  grade: { kind: 'grade' },
  unit: str(CAPS.meta),
  topic: str(CAPS.meta),
  ngss: { kind: 'ngss' },
  estimated_minutes: { kind: 'int', min: 5, max: 120 },
};
const commonOptional = ['estimated_minutes', 'topic'];

export const SCHEMAS = {
  worksheet: obj({ ...common, questions: arr(question, 3, 15) }, commonOptional),
  quiz: obj({ ...common, questions: arr(question, 3, 20), rubric: arr(rubricRow, 1, 4) }, commonOptional),
  lab: obj(
    {
      ...common,
      scenario: str(CAPS.scenario),
      question: str(CAPS.prompt),
      materials: arr(str(CAPS.material), 2, 15),
      safety: arr(str(CAPS.safety), 1, 6),
      procedure: arr(str(CAPS.step), 3, 15),
      data_table: obj({ columns: arr(str(CAPS.column), 2, 6), rows: { kind: 'int', min: 2, max: 12 } }),
      analysis: arr(obj({ prompt: str(CAPS.prompt), answer: str(CAPS.answer) }), 2, 8),
      rubric: arr(rubricRow, 1, 4),
    },
    [...commonOptional, 'scenario'],
  ),
  cer: obj(
    {
      ...common,
      scenario: str(CAPS.scenario),
      data: obj({ columns: arr(str(CAPS.column), 2, 6), rows: arr(arr(str(CAPS.cell), 2, 6), 1, 10) }),
      prompt: str(CAPS.prompt),
      sample: obj({ claim: str(CAPS.answer), evidence: str(CAPS.answer), reasoning: str(CAPS.answer) }),
      rubric: arr(rubricRow, 3, 3),
    },
    [...commonOptional, 'data'],
  ),
};

export const NGSS_RE = /^MS-(PS|LS|ESS|ETS)\d-\d+$/;

export function wordCount(s) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export function sentenceCount(s) {
  const t = s.trim();
  if (!t) return 0;
  // A sentence ends at . ? ! followed by space or end. Decimals like 2.5 do not split.
  const parts = t.split(/[.?!]+(?:["')\]]*)(?:\s+|$)/).filter((p) => p.trim().length > 0);
  return parts.length;
}

function check(spec, value, path, errors) {
  const at = path || '(root)';
  switch (spec.kind) {
    case 'string': {
      if (typeof value !== 'string' || !value.trim()) return errors.push(`${at}: must be non-empty text`);
      const w = wordCount(value);
      if (w > spec.cap) errors.push(`${at}: ${w} words, over the cap of ${spec.cap}`);
      const n = sentenceCount(value);
      if (n > MAX_SENTENCES) errors.push(`${at}: ${n} sentences, over the cap of ${MAX_SENTENCES}`);
      return;
    }
    case 'enum':
      if (!spec.values.includes(value)) errors.push(`${at}: must be one of ${spec.values.join(', ')}`);
      return;
    case 'grade':
      if (!['6', '7', '8'].includes(String(value))) errors.push(`${at}: must be grade 6, 7 or 8`);
      return;
    case 'ngss':
      if (typeof value !== 'string' || !NGSS_RE.test(value)) errors.push(`${at}: must be an NGSS middle school code such as MS-LS1-2`);
      return;
    case 'int':
      if (!Number.isInteger(value) || value < spec.min || value > spec.max)
        errors.push(`${at}: must be a whole number from ${spec.min} to ${spec.max}`);
      return;
    case 'array':
      if (!Array.isArray(value)) return errors.push(`${at}: must be a list`);
      if (value.length < spec.min || value.length > spec.max)
        errors.push(`${at}: has ${value.length} items, needs ${spec.min} to ${spec.max}`);
      value.forEach((v, i) => check(spec.item, v, `${path}[${i}]`, errors));
      return;
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return errors.push(`${at}: must be an object`);
      for (const k of Object.keys(value)) {
        if (!(k in spec.fields)) errors.push(`${path ? path + '.' : ''}${k}: field not allowed`);
      }
      for (const [k, sub] of Object.entries(spec.fields)) {
        const p = path ? `${path}.${k}` : k;
        if (value[k] === undefined || value[k] === null) {
          if (!spec.optional.includes(k)) errors.push(`${p}: missing`);
          continue;
        }
        check(sub, value[k], p, errors);
      }
      return;
    }
  }
}

export function validate(a) {
  const errors = [];
  if (!a || typeof a !== 'object' || Array.isArray(a)) return ['(root): must be a JSON object'];
  if (!TYPES.includes(a.type)) return [`type: must be one of ${TYPES.join(', ')}`];
  check(SCHEMAS[a.type], a, '', errors);
  // Extra rules beyond shape.
  for (const [i, q] of (Array.isArray(a.questions) ? a.questions : []).entries()) {
    if (q && Array.isArray(q.choices) && typeof q.answer === 'string') {
      const ok = q.choices.some((c) => typeof c === 'string' && c.trim().toLowerCase() === q.answer.trim().toLowerCase());
      if (!ok) errors.push(`questions[${i}].answer: must match one of the choices word for word`);
    }
  }
  if (a.type === 'cer' && Array.isArray(a.rubric)) {
    const want = ['claim', 'evidence', 'reasoning'];
    a.rubric.forEach((r, i) => {
      if (r && typeof r.criterion === 'string' && r.criterion.trim().toLowerCase() !== want[i])
        errors.push(`rubric[${i}].criterion: must be "${want[i][0].toUpperCase() + want[i].slice(1)}"`);
    });
  }
  if (a.type === 'cer' && a.data && Array.isArray(a.data.rows) && Array.isArray(a.data.columns)) {
    a.data.rows.forEach((r, i) => {
      if (Array.isArray(r) && r.length !== a.data.columns.length)
        errors.push(`data.rows[${i}]: has ${r.length} cells, the table has ${a.data.columns.length} columns`);
    });
  }
  if (a.type === 'quiz' && Array.isArray(a.questions) && !a.questions.some((q) => q && !q.choices))
    errors.push('questions: a quiz needs at least one written-answer question (no choices) for the rubric');
  return errors;
}

// Every string in the assignment with its path, for the flagger and the critic.
export function stringFields(a, path = '', out = []) {
  if (typeof a === 'string') out.push([path, a]);
  else if (Array.isArray(a)) a.forEach((v, i) => stringFields(v, `${path}[${i}]`, out));
  else if (a && typeof a === 'object')
    for (const [k, v] of Object.entries(a)) stringFields(v, path ? `${path}.${k}` : k, out);
  return out;
}

export function getPath(obj, path) {
  const keys = path.match(/[^.[\]]+/g) || [];
  return keys.reduce((o, k) => (o == null ? undefined : o[/^\d+$/.test(k) ? Number(k) : k]), obj);
}

export function setPath(obj, path, value) {
  const keys = (path.match(/[^.[\]]+/g) || []).map((k) => (/^\d+$/.test(k) ? Number(k) : k));
  let o = obj;
  for (const k of keys.slice(0, -1)) {
    if (o == null || typeof o !== 'object') return false;
    o = o[k];
  }
  const last = keys[keys.length - 1];
  if (o == null || typeof o !== 'object' || typeof o[last] !== 'string') return false;
  o[last] = value;
  return true;
}
