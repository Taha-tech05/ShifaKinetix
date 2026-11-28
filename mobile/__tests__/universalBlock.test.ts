// The shared universal block (S6): the TypeScript merge must behave exactly like merge_universal in server/app/gate.py.
// shared/universal_merge_cases.json is read by this test and by server/tests/test_universal_block.py. Draft, awaiting clinician review.
import fixture from '../../shared/universal_merge_cases.json';
import { BANKS, UniversalBlockError, mergeUniversal } from '../src/gate/evaluate';

type Case = { name: string; questionsDoc: any; rulesDoc: any; expect: { error?: boolean; questions?: string[][]; rules?: string[][] } };
const cases = fixture.cases as unknown as Case[];

describe('mergeUniversal against the shared cases', () => {
  test.each(cases.map((c) => [c.name, c] as [string, Case]))('%s', (_name, c) => {
    const run = () => mergeUniversal('test', c.questionsDoc, c.rulesDoc, fixture.universal, fixture.universal);
    if (c.expect.error) {
      expect(run).toThrow(UniversalBlockError);
      return;
    }
    const merged = run();
    expect(merged.questions.map((q: any) => [q.questionId, q.wording])).toEqual(c.expect.questions);
    expect(merged.rules.map((r: any) => [r.ruleId, r.description])).toEqual(c.expect.rules);
  });

  test('the cases cover results and errors', () => {
    expect(cases.some((c) => c.expect.error)).toBe(true);
    expect(cases.some((c) => !c.expect.error)).toBe(true);
    expect(cases.length).toBeGreaterThanOrEqual(15);
  });

  test('no region bank includes the block yet, so no output changes', () => {
    expect(Object.keys(BANKS).length).toBe(13);
  });
});
