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
    'a path reaching %s says which area the safety questions covered, and to ask a doctor', async (_n, other) => {
      confirm([areas('knee')[0], areas(other)[0]]);
      const text = await render();
      expect(text).toContain('The safety questions only covered');
      expect(text).toContain('1122');
      expect(text.toLowerCase()).not.toMatch(/muscle may|diagnos|injur|torn/);
    });

  test('it says nothing about a care level, and the gate answers are untouched', async () => {
    const before = useSession.getState().answers;
    confirm([areas('knee')[0], areas('chest')[0]]);
    await render();
    expect(useSession.getState().answers).toBe(before);
    expect(t('trace.guidanceOther', { area: 'x' }).toLowerCase()).not.toMatch(/urgent|emergency|today|immediately/);
  });
});
