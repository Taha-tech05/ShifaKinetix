// Version 3 adds optional keys to an answer (source, rawText). The gate must ignore them.
// Draft, awaiting clinician review. Same check as server/tests/test_answer_extra_keys.py.
import abdomenCases from '../../shared/gate_test_cases_abdomen.json';
import ankleCases from '../../shared/gate_test_cases_ankle.json';
import calfCases from '../../shared/gate_test_cases_calf.json';
import chestCases from '../../shared/gate_test_cases_chest.json';
import elbowCases from '../../shared/gate_test_cases_elbow.json';
import forearmCases from '../../shared/gate_test_cases_forearm.json';
import headCases from '../../shared/gate_test_cases_head.json';
import hipCases from '../../shared/gate_test_cases_hip.json';
import kneeCases from '../../shared/gate_test_cases_knee.json';
import lumbarCases from '../../shared/gate_test_cases_lumbar.json';
import neckCases from '../../shared/gate_test_cases_neck.json';
import shoulderCases from '../../shared/gate_test_cases.json';
import wristCases from '../../shared/gate_test_cases_wrist.json';
import { BANKS, evaluateRegion } from '../src/gate/evaluate';

type Case = { caseId: string; answers: Record<string, unknown>[]; expectedVerdict: string; expectedOutput: unknown };
const CASES: Record<string, Case[]> = {
  shoulder: shoulderCases.cases as Case[], knee: kneeCases.cases as Case[], lumbar: lumbarCases.cases as Case[],
  ankle: ankleCases.cases as Case[], neck: neckCases.cases as Case[], hip: hipCases.cases as Case[],
  elbow: elbowCases.cases as Case[], wrist: wristCases.cases as Case[], chest: chestCases.cases as Case[],
  abdomen: abdomenCases.cases as Case[], calf: calfCases.cases as Case[], forearm: forearmCases.cases as Case[],
  head: headCases.cases as Case[],
};

test('every region has cases', () => {
  expect(Object.keys(CASES).sort()).toEqual(Object.keys(BANKS).sort());
});

describe.each(Object.keys(BANKS))('%s', (region) => {
  test('extra answer keys never change the gate output', () => {
    for (const c of CASES[region]) {
      const plain = evaluateRegion(JSON.parse(JSON.stringify(c.answers)), region);
      const extra = c.answers.map((a) => ({ ...a, source: 'chip', rawText: 'typed words', somethingNew: [1, 2] }));
      expect(evaluateRegion(extra, region)).toEqual(plain);
      expect(plain).toEqual(c.expectedOutput);
    }
  });

  test('a source value never makes an unknown answer safe', () => {
    for (const c of CASES[region].filter((x) => x.expectedVerdict !== 'SAFE')) {
      const extra = c.answers.map((a) => ({ ...a, source: a.state === 'answered' ? 'chip' : 'not_sure', rawText: null }));
      expect(evaluateRegion(extra, region).verdict).toBe(c.expectedVerdict);
    }
  });
});
