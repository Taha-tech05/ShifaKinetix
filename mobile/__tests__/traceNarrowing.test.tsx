// A confirmed trace in the live questions: the chosen questions are asked, the flow still concludes, the safety check does not
// change, and the patient gets fixed region-level words when the path reaches further. Real data. Fictional answers.
import { act, create } from 'react-test-renderer';
import { liveInput, liveSteps, submitQuestion, totalSteps } from '../src/flow/live';
import type { Answer } from '../src/gate/evaluate';
import { setLanguage, t } from '../src/i18n';
import { discriminatorIds } from '../src/narrowing/bank';
import { evaluateLive, muscleStepCount } from '../src/narrowing/live';
import { mapOf } from '../src/regions/maps';
import type { RegionKey } from '../src/regions/registry';
import { useSession } from '../src/store/session';
import { currentTraceEvidence } from '../src/trace/evidence';
import { TRACE_PRIOR } from '../src/trace/policy';
import type { Candidate } from '../src/trace/snap';
import { currentStops, EMPTY, stopKey } from '../src/trace/state';
import { useTrace } from '../src/trace/store';
import { TraceGuidance } from '../src/trace/TraceGuidance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function select(key: RegionKey) {
  const map = mapOf(key);
  useSession.getState().reset();
  useSession.getState().setSelection({ regionId: map.regions[0].id, subRegionId: map.subRegions[0].id, point: { x: 0, y: 0, z: 0 },
    layer: 'muscle', hitStructure: null });
  useSession.setState({ gateVerdict: 'SAFE', mode: 'exact', runGate: () => 'SAFE' });
}
const areas = (key: RegionKey): Candidate[] => mapOf(key).subRegions.map((s) => ({ regionId: mapOf(key).regions[0].id, subRegionId: s.id }));
function confirm(picks: Candidate[]) {
  useTrace.getState().reset();
  for (const a of picks) useTrace.getState().dispatch({ type: 'pick', area: a });
  useTrace.getState().dispatch({ type: 'review' });
  useTrace.getState().dispatch({ type: 'confirm' });
}
const muscleSteps = () => liveSteps('exact').filter((s) => s.id.length > 0 && discriminatorIds(currentKey).includes(s.id)).map((s) => s.id);
let currentKey: RegionKey = 'knee';
const realRunGate = useSession.getState().runGate;
const unsure = (id: string): Answer => ({ questionId: id, type: 'yesno', state: 'unknown', value: null });

beforeEach(() => { setLanguage('en'); useTrace.getState().reset(); currentKey = 'knee'; select('knee'); });
afterEach(() => { useSession.setState({ runGate: realRunGate }); useSession.getState().reset(); useTrace.getState().reset(); });

test('without a trace the whole list is asked, as before', () => {
  expect(currentTraceEvidence()).toBeNull();
  expect(muscleSteps()).toEqual(discriminatorIds('knee'));
});

test('with a trace only the chosen questions are asked, in order, and there are fewer steps', () => {
  const without = totalSteps('exact');
  confirm(areas('knee'));
  const { questionIds, muscles } = currentTraceEvidence()!;
  expect(muscles.length).toBeGreaterThan(1);
  expect(questionIds.length).toBeGreaterThan(0);
  expect(muscleSteps()).toEqual(questionIds);
  expect(totalSteps('exact')).toBeLessThanOrEqual(without);
});

test('"I cannot trace it" and an unconfirmed path change nothing', () => {
  useTrace.getState().dispatch({ type: 'cannot' });
  expect(currentTraceEvidence()).toBeNull();
  useTrace.getState().reset();
  useTrace.getState().dispatch({ type: 'pick', area: areas('knee')[0] });
  expect(currentTraceEvidence()).toBeNull();
  expect(muscleSteps()).toEqual(discriminatorIds('knee'));
});

test('the flow still concludes after the shorter list, also when every answer is Not sure', () => {
  confirm(areas('knee'));
  let state = null;
  for (const step of liveSteps('exact')) state = submitQuestion(unsure(step.id) as never).state;
  expect(state!.stop).toBe(true);
  expect(state!.provisional).toBe(false);
  const chosen = currentTraceEvidence()!.questionIds.length;
  expect(muscleStepCount('exact', 'knee', chosen)).toBe(chosen);
});

test('a traced muscle gets a small start, below a tapped one; "Not sure" adds nothing to it', () => {
  confirm(areas('knee'));
  const input = liveInput(useSession.getState())!;
  expect(input.trace!.muscles).toEqual(currentTraceEvidence()!.muscles);
  const strengths = (i: typeof input) => evaluateLive(i, 'exact').candidates.map((c) => c.strength);
  const before = strengths(input);
  expect(Math.max(...before)).toBeGreaterThanOrEqual(TRACE_PRIOR);
  expect(strengths({ ...input, answers: currentTraceEvidence()!.questionIds.map(unsure) })).toEqual(before);
});

/** English approved by Zaid, docs/review/trace-wording-zd2t.md. */
const APPROVED_OUTSIDE = 'Part of your pain path may be outside the area you chose. The safety questions were chosen for that area only, so they may miss warning signs for other places. Please see a doctor about those places too. If it feels urgent, see a doctor now or call Rescue 1122.';

describe('the fixed guidance', () => {
  let tree: ReturnType<typeof create>;
  const render = async () => { await act(async () => { tree = create(<TraceGuidance />); }); return JSON.stringify(tree.toJSON()); };
  afterEach(() => act(() => tree.unmount()));

  test('nothing for a short trace inside the area', async () => {
    confirm([areas('knee')[0], areas('knee')[0]]);
    expect(currentTraceEvidence()!.flags).not.toContain('crosses_regions');
    expect(await render()).not.toContain('1122');
  });

  test.each([['another leg area', 'ankle'], ['the chest', 'chest'], ['the abdomen', 'abdomen'], ['the head and jaw', 'head']] as const)(
    'a path reaching %s shows the approved warning, to see a doctor', async (_n, other) => {
      confirm([areas('knee')[0], areas(other)[0]]);
      const text = await render();
      expect(text).toContain(APPROVED_OUTSIDE);
      expect(text.toLowerCase()).not.toMatch(/muscle may|diagnos|injur|torn/);
    });

  test('it says nothing about a care level, and the gate answers are untouched', async () => {
    const before = useSession.getState().answers;
    confirm([areas('knee')[0], areas('chest')[0]]);
    await render();
    expect(useSession.getState().answers).toBe(before);
    expect(t('trace.guidanceOther')).toBe(APPROVED_OUTSIDE);
  });

  // the doctor-only chest, abdomen and head flag must not by itself tell the patient the path goes outside
  test.each(['chest', 'abdomen', 'head'] as const)('a path wholly inside a chosen %s shows no outside warning', async (key) => {
    currentKey = key;
    select(key);
    confirm([areas(key)[0], areas(key)[1]]);
    expect(currentTraceEvidence()!.flags).toContain('touches_chest_jaw_abdomen');
    expect(currentTraceEvidence()!.mayBeOutside).toBe(false);
    expect(await render()).not.toContain(APPROVED_OUTSIDE);
  });

  const own = () => areas('knee')[0];
  const elsewhere = () => areas('ankle')[0];
  const point = (seq: number, extra: object) => ({ seq, stroke: 0, x: 0, y: 0, z: 0, meshName: 'm', layer: 'muscle' as const,
    regionId: null, subRegionId: null, zoneId: null, resolution: 'unmapped' as const, ...extra });
  const known = (seq: number, a: Candidate) => point(seq, { ...a, resolution: 'sub_region' });
  const either = (seq: number, ...candidates: Candidate[]) => point(seq, { resolution: 'ambiguous', candidates });
  const drawn = (points: ReturnType<typeof point>[], choices: Record<string, Candidate | null> = {}) =>
    useTrace.setState({ trace: { ...EMPTY, phase: 'confirmed', inputMethod: 'drag', points: points as never, choices } });

  test('a point that could be the chosen area or another one shows the warning', async () => {
    drawn([known(0, own()), either(1, own(), elsewhere())]);
    expect(currentTraceEvidence()!.flags).not.toContain('crosses_regions');
    expect(await render()).toContain(APPROVED_OUTSIDE);
  });

  test('a point with no known area shows the warning', async () => {
    drawn([known(0, own()), point(1, {})]);
    expect(await render()).toContain(APPROVED_OUTSIDE);
  });

  test('a point that could only be inside the chosen area shows nothing', async () => {
    drawn([known(0, own()), either(1, areas('knee')[0], areas('knee')[1])]);
    expect(await render()).not.toContain(APPROVED_OUTSIDE);
  });

  test("the patient's own choice at review settles a two-way point; Not sure keeps the warning", async () => {
    const points = [known(0, own()), either(1, own(), elsewhere())];
    drawn(points);
    const key = stopKey(currentStops(useTrace.getState().trace)[1]);
    drawn(points, { [key]: own() });
    expect(currentTraceEvidence()!.mayBeOutside).toBe(false);
    drawn(points, { [key]: null });
    expect(await render()).toContain(APPROVED_OUTSIDE);
  });
});
