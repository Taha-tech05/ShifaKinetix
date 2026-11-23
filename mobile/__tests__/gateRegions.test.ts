// Every non-shoulder region bank: the shared cases and the same four safety properties as the shoulder.
// Adding a region to BANKS (and its case file below) adds it here. Draft, awaiting clinician review.
import abdomenCases from '../../shared/gate_test_cases_abdomen.json';
import headCases from '../../shared/gate_test_cases_head.json';
import calfCases from '../../shared/gate_test_cases_calf.json';
import forearmCases from '../../shared/gate_test_cases_forearm.json';
import ankleCases from '../../shared/gate_test_cases_ankle.json';
import elbowCases from '../../shared/gate_test_cases_elbow.json';
import chestCases from '../../shared/gate_test_cases_chest.json';
import hipCases from '../../shared/gate_test_cases_hip.json';
import kneeCases from '../../shared/gate_test_cases_knee.json';
import lumbarCases from '../../shared/gate_test_cases_lumbar.json';
import neckCases from '../../shared/gate_test_cases_neck.json';
import wristCases from '../../shared/gate_test_cases_wrist.json';
import { Answer, Bank, BANKS, GateOutput, isAskedQuestion, impliedAnswer, evaluate, SafetyAnswer } from '../src/gate/evaluate';

type Case = (typeof kneeCases.cases)[number];
const CASES: Record<string, Case[]> = { knee: kneeCases.cases, lumbar: lumbarCases.cases as Case[], ankle: ankleCases.cases as Case[],
  neck: neckCases.cases as Case[],
  hip: hipCases.cases as Case[],
  elbow: elbowCases.cases as Case[],
  wrist: wristCases.cases as Case[],
  chest: chestCases.cases as Case[],
  abdomen: abdomenCases.cases as Case[],
  calf: calfCases.cases as Case[],
  forearm: forearmCases.cases as Case[],
  head: headCases.cases as Case[] };
const REGIONS = Object.keys(BANKS).filter((r) => r !== 'shoulder');

test('every region in BANKS has a case file', () => {
  expect(Object.keys(CASES).sort()).toEqual([...REGIONS].sort());
});

const RANK = { ROUTINE: 0, SOON: 1, URGENT: 3, EMERGENCY: 4 } as const;
const rank = (o: GateOutput) => (o.verdict === 'CLARIFY' ? 2 : RANK[o.level!]);
function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];
const SAMPLES = 1500;

describe.each(REGIONS)('%s bank, draft, awaiting clinician review', (region) => {
  const bank: Bank = BANKS[region];
  const run = (answers: unknown) => evaluate(answers, bank);
  /** Answer values from least to most worrying. */
  const scale = (id: string): (boolean | string | number)[] => {
    const q = bank.questions.find((x) => x.questionId === id)!;
    if (q.type === 'yesno') return [false, true];
    if (q.type === 'choice') return q.options!.map((o) => o.value);
    return q.type === 'number' ? [0, 3, 5, 6, 7, 8, 10] : [0, 10, 400];
  };
  const type = (id: string) => bank.questions.find((q) => q.questionId === id)!.type as SafetyAnswer['type'];
  const randomAnswers = (r: () => number): SafetyAnswer[] => {
    const out: SafetyAnswer[] = [];
    for (const q of bank.questions) {
      const roll = r();
      if (roll < 0.15) continue;
      if (roll < 0.25) { out.push({ questionId: q.questionId, type: type(q.questionId), value: null, state: 'unknown', clarificationAttempted: r() < 0.5 }); continue; }
      const values = scale(q.questionId);
      out.push({ questionId: q.questionId, type: type(q.questionId), value: r() < 0.6 ? values[0] : pick(r, values), state: 'answered' });
    }
    return out;
  };
  const replace = (answers: SafetyAnswer[], a: SafetyAnswer) => [...answers.filter((x) => x.questionId !== a.questionId), a];

  test.each(CASES[region])('$caseId: $description', (c) => {
    const result = run(c.answers as Answer[]);
    expect(result.verdict).toBe(c.expectedVerdict);
    expect(result).toEqual(c.expectedOutput);
    if ('mustNotBe' in c) expect(result.verdict).not.toBe(c.mustNotBe);
  });

  test('at least 20 cases, danger cases first', () => {
    const verdicts = CASES[region].map((c) => c.expectedVerdict);
    expect(verdicts.length).toBeGreaterThanOrEqual(20);
    expect(verdicts.slice(verdicts.findIndex((v) => v !== 'RED_FLAG'))).not.toContain('RED_FLAG');
  });

  test('every question and rule has a source and the draft label', () => {
    for (const item of [...bank.questions, ...bank.rules]) {
      expect(item.source.trim()).not.toBe('');
      expect(item.label).toBe('draft, awaiting clinician review');
    }
    expect(JSON.stringify(bank)).not.toMatch(/doctor-validated/i);
  });

  test('a shoulder answer is not valid in this bank', () => {
    expect(bank.questions.some((q) => q.questionId === 'sensation')).toBe(false);
    expect(run([{ questionId: 'sensation', type: 'yesno', value: false, state: 'answered' }]).firedRules[0].ruleId).toBe('INPUT_INVALID');
  });

  test('a more worrying answer never lowers the care level', () => {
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

  test('"Not sure" never gives a lower care level than the least worrying answer', () => {
    const r = rng(11);
    for (let i = 0; i < SAMPLES; i += 1) {
      const answers = randomAnswers(r);
      for (const q of bank.questions) {
        const no = replace(answers, { questionId: q.questionId, type: type(q.questionId), value: scale(q.questionId)[0], state: 'answered' });
        const unsure = replace(answers, { questionId: q.questionId, type: type(q.questionId), value: null, state: 'unknown' });
        expect(rank(run(unsure))).toBeGreaterThanOrEqual(rank(run(no)));
      }
    }
  });

  test('a hard stop always wins over the points total', () => {
    const r = rng(13);
    for (let i = 0; i < SAMPLES; i += 1) {
      const out = run(randomAnswers(r));
      if (out.firedRules.some((f) => f.level)) {
        expect(out.verdict).toBe('RED_FLAG');
        expect(['URGENT', 'EMERGENCY']).toContain(out.level);
      }
    }
  });

  test('every questionnaire path to SAFE has answered or closed every hard-stop question', () => {
    const r = rng(17);
    let safe = 0;
    for (let i = 0; i < SAMPLES; i += 1) {
      // Each path draws its own danger rate, so paths range from almost all safe answers to many worrying ones.
      // That keeps SAFE paths plentiful whatever the size of the bank, with no per-bank tuning.
      const danger = r() * 0.3;
      const answers: SafetyAnswer[] = [];
      for (let step = 0; step < bank.questions.length; step += 1) {
        const next = bank.questions.find((q) => isAskedQuestion(q, answers) && !answers.some((a) => a.questionId === q.questionId));
        if (!next) break;
        const unknown = r() < danger / 2;
        answers.push({ questionId: next.questionId, type: type(next.questionId), state: unknown ? 'unknown' : 'answered',
          value: unknown ? null : r() < danger ? pick(r, scale(next.questionId)) : scale(next.questionId)[0], clarificationAttempted: unknown || undefined });
      }
      if (run(answers).verdict !== 'SAFE') continue;
      safe += 1;
      for (const q of bank.questions.filter((x) => x.tier === 'hardStop')) {
        expect(impliedAnswer(answers, q.questionId, bank)?.state).toBe('answered');
      }
    }
    expect(safe).toBeGreaterThan(100);
  });
});
