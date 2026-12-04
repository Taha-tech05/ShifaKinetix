// Invariants that later work must keep: a pain trace never changes the safety check; A_only regions never reach a movement; and
// the shoulder flow stays as it is. Real banks, narrowing data and stores. Fictional answers only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { liveSteps, stepIndexOf, totalSteps } from '../src/flow/live';
import { bankFor } from '../src/gate/evaluate';
import type { Answer, Question as GateQuestion } from '../src/gate/evaluate';
import { safetyFingerprint } from '../src/gate/safetySession';
import { MOVEMENTS } from '../src/movement/movements';
import { movementsFor } from '../src/movement/regionMovements';
import { discriminatorIds, supportsOf } from '../src/narrowing/bank';
import { evaluateLive } from '../src/narrowing/live';
import { narrowingModeFor } from '../src/narrowing/mode';
import { structureIds } from '../src/narrowing/structureBank';
import { mapOf } from '../src/regions/maps';
import { REGION_KEYS } from '../src/regions/registry';
import type { RegionKey } from '../src/regions/registry';
import { useSession } from '../src/store/session';
import type { Candidate } from '../src/trace/snap';
import { useTrace } from '../src/trace/store';

type Question = GateQuestion & { dangerAnswers?: unknown[] };

function select(key: RegionKey) {
  const map = mapOf(key);
  useSession.getState().reset();
  useSession.getState().setSelection({ regionId: map.regions[0].id, subRegionId: map.subRegions[0].id, point: { x: 0, y: 0, z: 0 },
    layer: 'muscle', hitStructure: null });
}
const area = (key: RegionKey, n = 0): Candidate => {
  const map = mapOf(key);
  return { regionId: map.regions[0].id, subRegionId: map.subRegions[n % map.subRegions.length].id };
};
/** A confirmed trace made from the list, through the real reducer. */
function trace(areas: Candidate[]) {
  useTrace.getState().reset();
  for (const a of areas) useTrace.getState().dispatch({ type: 'pick', area: a });
  useTrace.getState().dispatch({ type: 'review' });
  useTrace.getState().dispatch({ type: 'confirm' });
  expect(useTrace.getState().trace.phase).toBe('confirmed');
}
const TRACES: ((key: RegionKey) => void)[] = [
  () => { useTrace.getState().reset(); useTrace.getState().dispatch({ type: 'cannot' }); }, // unknown
  (key) => trace([area(key, 0), area(key, 1)]), // inside the region
  (key) => trace([area(key), area(key === 'knee' ? 'ankle' : 'knee')]), // across regions
  (key) => trace([area(key), area('chest'), area('abdomen'), area('head')]), // through chest, abdomen and jaw
  () => trace(REGION_KEYS.slice(0, 12).map((k) => area(k))), // as long as it can be
];

/** The value of a question that is not a danger answer, when there is one. */
function calm(q: Question): Answer['value'] {
  const danger = (q.dangerAnswers ?? []) as unknown[];
  const options: unknown[] = q.type === 'yesno' ? [false, true] : q.type === 'choice' ? (q.options ?? []).map((o) => o.value) : [q.min ?? 0];
  return (options.find((v) => !danger.includes(v)) ?? options[0]) as Answer['value'];
}
const SETS = ['nothing answered', 'calm', 'all not sure', 'one danger answer'] as const;
function answerSet(key: RegionKey, name: (typeof SETS)[number]): Answer[] {
  const qs = bankFor(key)!.questions as Question[];
  const answer = (q: Question, value: Answer['value']): Answer => ({ questionId: q.questionId, type: q.type, value,
    state: value === null ? 'unknown' : 'answered' });
  if (name === 'nothing answered') return [];
  if (name === 'calm') return qs.map((q) => answer(q, calm(q)));
  if (name === 'all not sure') return qs.map((q) => answer(q, null));
  const danger = qs.find((q) => (q.dangerAnswers ?? []).length > 0)!;
  return qs.map((q) => answer(q, q === danger ? (danger.dangerAnswers as Answer['value'][])[0] : calm(q)));
}

afterEach(() => { useTrace.getState().reset(); useSession.getState().reset(); });

describe.each(REGION_KEYS)('%s: no pain trace changes the safety check', (key) => {
  test.each(SETS)('%s', (name) => {
    select(key);
    useSession.setState({ answers: answerSet(key, name) });
    useSession.getState().runGate();
    const snapshot = () => JSON.parse(JSON.stringify({ output: useSession.getState().gateOutput,
      verdict: useSession.getState().gateVerdict, fingerprint: safetyFingerprint(useSession.getState()),
      blocked: useSession.getState().movementsBlocked }));
    const before = snapshot();
    const held = { answers: useSession.getState().answers, selection: useSession.getState().selection };
    for (const draw of TRACES) {
      draw(key);
      useSession.getState().runGate();
      expect(snapshot()).toEqual(before);
      expect(useSession.getState().answers).toBe(held.answers);
      expect(useSession.getState().selection).toBe(held.selection);
    }
  });
});

test('trace metadata is saved beside the safety snapshot and never enters gate inputs', () => {
  const source = readFileSync(join(__dirname, '../src/gate/safetySession.ts'), 'utf8');
  expect(source).toMatch(/const reviewInput = \(s: Context\) => withMovementUncertainty\(\[\s*\.\.\.s\.answers, \.\.\.structuredGateInputs\(s\.answers, s\.movementResults\),/);
  expect(source).toMatch(/saveContext\(id, \{ \.\.\.safetySnapshot\(s\), \.\.\.\(painTrace \? \{ painTrace \} : \{\}\) \},\s*evaluateSessionGate\(reviewInput\(s\)/);
});

const FOUR: RegionKey[] = ['ankle', 'knee', 'lumbar', 'shoulder'];

test('exactly shoulder, knee, ankle and lower back are A_and_B; every other region is A_only; an unknown one gets no movements', () => {
  expect(REGION_KEYS.filter((k) => narrowingModeFor(k) === 'A_and_B').sort()).toEqual(FOUR);
  expect(narrowingModeFor(null)).toBe('A_only');
  expect(narrowingModeFor('elsewhere' as RegionKey)).toBe('A_only');
});

describe.each(REGION_KEYS.filter((k) => !FOUR.includes(k)))('%s (A_only) cannot reach a movement', (key) => {
  test('in no mode, with or without a trace, and not by naming one', () => {
    select(key);
    for (const draw of [() => useTrace.getState().reset(), () => trace([area(key), area('knee'), area('shoulder')])]) {
      draw();
      for (const mode of ['region', 'exact'] as const) {
        expect(liveSteps(mode).filter((s) => s.kind === 'movement')).toEqual([]);
        for (const other of FOUR) for (const m of movementsFor(other)) expect(stepIndexOf(mode, m.id)).toBe(-1); // a review link
      }
    }
    expect(movementsFor(key)).toEqual([]);
  });
});

describe('the shoulder flow is unchanged', () => {
  const yes = (questionId: string): Answer => ({ questionId, type: 'yesno', value: true, state: 'answered' });
  const input = (answers: Answer[]) => ({ layer: 'muscle' as const, regionId: 'shoulder_right', subRegionId: 'front' as never,
    point: { x: 0, y: 0, z: 0 }, hitMeshName: null, depthAnswer: null, movementResults: [], answers });

  test('the same steps, in the same order', () => {
    select('shoulder');
    expect({ region: liveSteps('region'), exact: liveSteps('exact'), totals: [totalSteps('region'), totalSteps('exact')] }).toMatchSnapshot();
    expect(liveSteps('region').slice(0, MOVEMENTS.length).map((s) => s.id)).toEqual(MOVEMENTS.map((m) => m.id));
  });

  test('the same questions and the muscles each speaks for', () => {
    expect({ structure: structureIds('shoulder'),
      muscle: discriminatorIds('shoulder').map((id) => [id, supportsOf(id, 'right', 'shoulder')]) }).toMatchSnapshot();
  });

  test('the same narrowing result for the same answers', () => {
    const ids = discriminatorIds('shoulder');
    expect([[], [yes(ids[0])], [yes(ids[0]), yes(ids[1])], ids.map(yes)].map((answers) => evaluateLive(input(answers)))).toMatchSnapshot();
  });
});
