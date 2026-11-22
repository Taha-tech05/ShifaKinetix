// Knee bank (knee-1): the shared cases and the same four safety properties as the shoulder. Draft, awaiting clinician review.
import kneeCases from '../../shared/gate_test_cases_knee.json';
import { Answer, BANKS, GateOutput, isAskedQuestion, impliedAnswer, evaluate, SafetyAnswer } from '../src/gate/evaluate';

const KNEE = BANKS.knee;
const run = (answers: unknown) => evaluate(answers, KNEE);

describe('shared knee contract, draft, awaiting clinician review', () => {
  test.each(kneeCases.cases)('$caseId: $description', (c) => {
    const result = run(c.answers as Answer[]);
    expect(result.verdict).toBe(c.expectedVerdict);
    expect(result).toEqual(c.expectedOutput);
    if ('mustNotBe' in c) expect(result.verdict).not.toBe(c.mustNotBe);
  });

  test('danger cases come first', () => {
    const verdicts = kneeCases.cases.map((c) => c.expectedVerdict);
    const firstOther = verdicts.findIndex((v) => v !== 'RED_FLAG');
    expect(verdicts.slice(firstOther)).not.toContain('RED_FLAG');
  });

  test('every question and rule has a source and the draft label', () => {
    for (const item of [...KNEE.questions, ...KNEE.rules]) {
      expect(item.source.trim()).not.toBe('');
      expect(item.label).toBe('draft, awaiting clinician review');
    }
    expect(KNEE.questions.map((q) => q.wording).join(' ')).not.toMatch(/doctor-validated/i);
  });

  test('a shoulder answer is not valid in the knee bank', () => {
    expect(run([{ questionId: 'sensation', type: 'yesno', value: false, state: 'answered' }]).firedRules[0].ruleId).toBe('INPUT_INVALID');
  });
});

// ---- Safety properties over generated answer sets
const RANK = { ROUTINE: 0, SOON: 1, URGENT: 3, EMERGENCY: 4 } as const;
const rank = (o: GateOutput) => (o.verdict === 'CLARIFY' ? 2 : RANK[o.level!]);
/** Answer values from least to most worrying. */
function scale(id: string): (boolean | string | number)[] {
  const q = KNEE.questions.find((x) => x.questionId === id)!;
  if (q.type === 'yesno') return [false, true];
  if (q.type === 'choice') return q.options!.map((o) => o.value);
  return q.type === 'number' ? [0, 3, 5, 6, 7, 8, 10] : [0, 10, 400];
}
function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];
const type = (id: string) => KNEE.questions.find((q) => q.questionId === id)!.type as SafetyAnswer['type'];
function randomAnswers(r: () => number): SafetyAnswer[] {
  const out: SafetyAnswer[] = [];
  for (const q of KNEE.questions) {
    const roll = r();
    if (roll < 0.15) continue;
    if (roll < 0.25) { out.push({ questionId: q.questionId, type: type(q.questionId), value: null, state: 'unknown', clarificationAttempted: r() < 0.5 }); continue; }
    const values = scale(q.questionId);
    out.push({ questionId: q.questionId, type: type(q.questionId), value: r() < 0.6 ? values[0] : pick(r, values), state: 'answered' });
  }
  return out;
}
const replace = (answers: SafetyAnswer[], a: SafetyAnswer) => [...answers.filter((x) => x.questionId !== a.questionId), a];
const SAMPLES = 1500;

test('knee: a more worrying answer never lowers the care level', () => {
  const r = rng(7);
  for (let i = 0; i < SAMPLES; i += 1) {
    const answers = randomAnswers(r);
    const before = rank(run(answers));
    for (const a of answers.filter((x) => x.state === 'answered')) {
      const values = scale(a.questionId);
      for (const worse of values.slice(values.findIndex((v) => v === a.value) + 1)) {
        expect(rank(run(replace(answers, { ...a, value: worse })))).toBeGreaterThanOrEqual(before);
      }
    }
  }
});

test('knee: "Not sure" never gives a lower care level than the least worrying answer', () => {
  const r = rng(11);
  for (let i = 0; i < SAMPLES; i += 1) {
    const answers = randomAnswers(r);
    for (const q of KNEE.questions) {
      const no = replace(answers, { questionId: q.questionId, type: type(q.questionId), value: scale(q.questionId)[0], state: 'answered' });
      const unsure = replace(answers, { questionId: q.questionId, type: type(q.questionId), value: null, state: 'unknown' });
      expect(rank(run(unsure))).toBeGreaterThanOrEqual(rank(run(no)));
    }
  }
});

test('knee: a hard stop always wins over the points total', () => {
  const r = rng(13);
  for (let i = 0; i < SAMPLES; i += 1) {
    const out = run(randomAnswers(r));
    if (out.firedRules.some((f) => f.level)) {
      expect(out.verdict).toBe('RED_FLAG');
      expect(['URGENT', 'EMERGENCY']).toContain(out.level);
    }
  }
});

test('knee: every questionnaire path to SAFE has answered or closed every hard-stop question', () => {
  const r = rng(17);
  let safe = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const answers: SafetyAnswer[] = [];
    for (let step = 0; step < KNEE.questions.length; step += 1) {
      const next = KNEE.questions.find((q) => isAskedQuestion(q, answers) && !answers.some((a) => a.questionId === q.questionId));
      if (!next) break;
      const unknown = r() < 0.1;
      answers.push({ questionId: next.questionId, type: type(next.questionId), state: unknown ? 'unknown' : 'answered',
        value: unknown ? null : r() < 0.7 ? scale(next.questionId)[0] : pick(r, scale(next.questionId)), clarificationAttempted: unknown || undefined });
    }
    if (run(answers).verdict !== 'SAFE') continue;
    safe += 1;
    for (const q of KNEE.questions.filter((x) => x.tier === 'hardStop')) {
      expect(impliedAnswer(answers, q.questionId, KNEE)?.state).toBe('answered');
    }
  }
  expect(safe).toBeGreaterThan(100);
});
