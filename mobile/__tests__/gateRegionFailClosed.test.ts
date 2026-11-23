// A region with no registered safety bank fails closed, in the gate and the session gate. Never SAFE, never the shoulder.
// Mirrors server/tests/test_gate_region_failclosed.py; scripts/check_gate_parity.py compares the two languages directly.
// Draft, awaiting clinician review.
import shoulderCases from '../../shared/gate_test_cases.json';
import kneeCases from '../../shared/gate_test_cases_knee.json';
import { gateRegion, regionName } from '../src/gate/region';
import {
  Answer, Bank, bankFor, BANKS, evaluate, evaluateRegion, GateOutput, SHOULDER, unsupportedRegionOutput,
} from '../src/gate/evaluate';
import { nextSafetyStep, safetyProgress } from '../src/gate/safetyFlow';
import { evaluateSessionGate } from '../src/gate/sessionAdapter';

const EXPECTED: GateOutput = {
  verdict: 'RED_FLAG', level: 'URGENT', score: 0,
  firedRules: [{ ruleId: 'REGION_UNSUPPORTED', matchedAnswers: [], source: 'docs/gate-contract.md',
    reason: 'No safety questions for this region; clinical review required.' }],
};
const UNREGISTERED: unknown[] = ['hand', '', ' knee', 'KNEE', 'knee_left', 'constructor', '__proto__', 'toString',
  'hasOwnProperty', 'shoulder ', 'Shoulder', null, undefined, 5, true, ['knee'], { region: 'knee' }];

type Case = { caseId: string; answers: Answer[]; expectedOutput: GateOutput };
const SAFE_SHOULDER = (shoulderCases.cases as Case[]).find((c) => c.caseId === 'routine_low_risk')!.answers;
const KNEE_SAFE = (kneeCases.cases as Case[]).find((c) => c.expectedOutput.verdict === 'SAFE')!.answers;

describe('looking up a bank', () => {
  test('every registered region has its bank', () => {
    for (const [region, bank] of Object.entries(BANKS)) expect(bankFor(region)).toBe(bank);
    expect(bankFor('shoulder')).toBe(SHOULDER);
  });
  test.each(UNREGISTERED)('%p has no bank and the lookup never throws', (region) => {
    expect(bankFor(region)).toBeNull();
  });
});

describe('the gate', () => {
  test.each(UNREGISTERED)('region %p fails closed even for a perfectly safe set of answers', (region) => {
    expect(evaluateRegion(SAFE_SHOULDER, region)).toEqual(EXPECTED);
    expect(evaluateRegion(SAFE_SHOULDER, region).verdict).not.toBe('SAFE');
  });

  test.each(UNREGISTERED)('region %p fails closed whatever the answers are', (region) => {
    for (const answers of [SAFE_SHOULDER, [], null, 'x', [{ questionId: 'chest' }]]) {
      expect(evaluateRegion(answers, region)).toEqual(EXPECTED);
    }
  });

  test('a failed lookup passed as the bank no longer silently becomes the shoulder', () => {
    // BANKS['hand'] is undefined; a default parameter used to turn that into the shoulder bank.
    expect(evaluate(SAFE_SHOULDER, BANKS['hand'])).toEqual(EXPECTED);
    expect(evaluate(SAFE_SHOULDER, undefined)).toEqual(EXPECTED);
    expect(evaluate(SAFE_SHOULDER, null)).toEqual(EXPECTED);
  });

  test('a made-up bank fails closed, even one equal to the shoulder bank', () => {
    const forged: Bank = { ...SHOULDER };
    expect(evaluate(SAFE_SHOULDER, forged)).toEqual(EXPECTED);
    expect(evaluate(SAFE_SHOULDER, {} as Bank)).toEqual(EXPECTED);
    expect(evaluate(SAFE_SHOULDER, 'shoulder' as unknown as Bank)).toEqual(EXPECTED);
  });

  test('with no bank argument it is still the shoulder gate', () => {
    expect(evaluate(SAFE_SHOULDER).verdict).toBe('SAFE');
    expect(evaluate(SAFE_SHOULDER)).toEqual(evaluate(SAFE_SHOULDER, SHOULDER));
    expect(evaluate(SAFE_SHOULDER)).toEqual(evaluateRegion(SAFE_SHOULDER, 'shoulder'));
  });

  test('another region\'s answers are not read as shoulder answers', () => {
    expect(evaluateRegion(KNEE_SAFE, 'knee').verdict).toBe('SAFE');
    expect(evaluateRegion(KNEE_SAFE, 'shoulder').verdict).not.toBe('SAFE');
  });

  test('the output is a fresh object each time', () => {
    const first = unsupportedRegionOutput();
    first.verdict = 'SAFE'; first.firedRules.length = 0;
    expect(unsupportedRegionOutput()).toEqual(EXPECTED);
    expect(evaluateRegion(SAFE_SHOULDER, 'nowhere')).toEqual(EXPECTED);
  });
});

describe('the session gate', () => {
  test.each(UNREGISTERED)('region %p fails closed', (region) => {
    expect(evaluateSessionGate(SAFE_SHOULDER, region)).toEqual(EXPECTED);
  });
  test('no region argument is the shoulder; an explicit shoulder is the same', () => {
    expect(evaluateSessionGate(SAFE_SHOULDER).verdict).toBe('SAFE');
    expect(evaluateSessionGate(SAFE_SHOULDER)).toEqual(evaluateSessionGate(SAFE_SHOULDER, 'shoulder'));
  });
  test.each(Object.keys(BANKS))('matches the gate for every case of %s', (region) => {
    const file = region === 'shoulder' ? shoulderCases : require(`../../shared/gate_test_cases_${region}.json`);
    let checked = 0;
    for (const c of file.cases as Case[]) {
      if (c.expectedOutput.firedRules.some((r) => r.ruleId === 'INPUT_INVALID')) continue; // unknown ids are dropped here
      expect(evaluateSessionGate(c.answers, region)).toEqual(c.expectedOutput);
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(20);
  });
});

describe('the flow', () => {
  test('an unregistered region routes to the urgent screen, never to the safe report', () => {
    const output = evaluateSessionGate(SAFE_SHOULDER);
    for (const region of ['hand', null, undefined, 'constructor']) {
      expect(nextSafetyStep(SAFE_SHOULDER, output, region)).toEqual({ kind: 'route', to: '/report/urgent' });
    }
  });
  test('with no region argument the shoulder flow is unchanged', () => {
    expect(nextSafetyStep(SAFE_SHOULDER, evaluateSessionGate(SAFE_SHOULDER)))
      .toEqual({ kind: 'route', to: '/report/safe' });
  });
  test('the next question comes from the region\'s own bank', () => {
    const step = nextSafetyStep([], evaluateSessionGate([], 'knee'), 'knee');
    expect(step.kind).toBe('ask');
    if (step.kind === 'ask') expect(BANKS.knee.questions.map((q) => q.questionId)).toContain(step.question.questionId);
  });
  test('progress has a sensible value for an unregistered region', () => {
    expect(safetyProgress([], BANKS.knee.questions[0], 'hand')).toEqual({ n: 1, total: 1 });
    expect(safetyProgress([], BANKS.knee.questions[0], 'knee').total).toBeGreaterThan(1);
  });
});

describe('which region an intake has', () => {
  test('the region registry decides what a region id is (paired regions need a side, midline regions must not have one)', () => {
    expect(regionName('shoulder_right')).toBe('shoulder');
    expect(regionName('knee_left')).toBe('knee');
    expect(regionName('lumbar')).toBe('lumbar');
    expect(gateRegion('neck')).toBe('neck');
    for (const wrong of ['shoulder_right_top', '  Knee_left ', 'shoulder', 'neck_left', 'KNEE_left']) {
      expect(regionName(wrong)).toBe('');                                  // recorded, but not a region id: fails closed
      expect(evaluateRegion(SAFE_SHOULDER, gateRegion(wrong))).toEqual(EXPECTED);
    }
  });
  test('nothing recorded is the legacy shoulder, but anything malformed is NOT turned into the shoulder', () => {
    expect(regionName(null)).toBeNull();
    expect(gateRegion(null)).toBe('shoulder');
    expect(gateRegion(undefined)).toBe('shoulder');
    for (const bad of ['', '   ', '_left', 5, true, {}, []]) {
      expect(bankFor(gateRegion(bad))).toBeNull();
      expect(evaluateRegion(SAFE_SHOULDER, gateRegion(bad))).toEqual(EXPECTED);
    }
  });
});
