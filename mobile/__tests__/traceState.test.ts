// Pain trace state rules (docs/trace-and-description-plan.md section 6). The snapping is replaced by fixed places here: its own
// rules are tested in traceSnap.test.ts.
import { addSample, endStroke, MAX_WAITING, newDrawQueue, SAMPLES_PER_FRAME, takeForFrame } from '../src/components/body3d/drawQueue';
import { useSession } from '../src/store/session';
import { safetyFingerprint } from '../src/gate/safetySession';
import { canConfirm, canReview, currentStops, EMPTY, LIMITS, stopKey, traceOf, traceReducer } from '../src/trace/state';
import type { TraceAction, TraceState } from '../src/trace/state';
import { useTrace } from '../src/trace/store';

const A = { regionId: 'knee_left', subRegionId: 'knee_front' };
const B = { regionId: 'ankle_left', subRegionId: 'shin_front' };
const C = { regionId: 'calf_left', subRegionId: 'front' };
jest.mock('../src/trace/snap', () => ({
  snapPoint: (_p: unknown, mesh: string) => {
    if (mesh === 'none') return { regionId: null, subRegionId: null, zoneId: null, resolution: 'unmapped' };
    if (mesh === 'both') return { regionId: null, subRegionId: null, zoneId: null, resolution: 'ambiguous', candidates: [{ regionId: 'ankle_left', subRegionId: 'shin_front' }, { regionId: 'calf_left', subRegionId: 'front' }] };
    const [regionId, subRegionId] = mesh.split('/');
    return { regionId, subRegionId, zoneId: null, resolution: 'sub_region' };
  },
}));

const at = (mesh: string): TraceAction => ({ type: 'sample', hit: { point: { x: 0, y: 1, z: 0 }, meshName: mesh, layer: 'muscle' }, sex: 'male' });
const a = at(`${A.regionId}/${A.subRegionId}`);
const b = at(`${B.regionId}/${B.subRegionId}`);
const run = (...actions: TraceAction[]) => actions.reduce<TraceState>(traceReducer, EMPTY);
const end: TraceAction = { type: 'strokeEnd' };
const places = (s: TraceState) => currentStops(s).map((x) => x.regionId);

test('stops keep drawing order; only neighbours in one stroke merge; going back to an area stays', () => {
  expect(places(run(a, a, b, b, a, end))).toEqual([A.regionId, B.regionId, A.regionId]);
  expect(places(run(a, end, a, end))).toEqual([A.regionId, A.regionId]); // lifting the finger starts a new stroke
});

test('leaving the body breaks the stroke: the gap is never joined', () => {
  const s = run(a, { type: 'sample', hit: null, sex: 'male' }, a);
  expect(s.points.map((p) => p.stroke)).toEqual([1, 2]);
});

test('a sample with no area is kept as a point but makes no stop, so noise cannot fill the stop limit', () => {
  const s = run(a, ...Array<TraceAction>(20).fill(at('none')), b);
  expect(s.points).toHaveLength(22);
  expect(places(s)).toEqual([A.regionId, B.regionId]);
});

test.each([
  ['points', Array.from({ length: LIMITS.points + 5 }, () => a)],
  ['stops', Array.from({ length: LIMITS.stops + 3 }, (_, i) => (i % 2 ? a : b))],
  // drawn lines (two samples each): taps have their own, larger limit (traceInput.test.tsx)
  ['strokes', Array.from({ length: LIMITS.strokes + 3 }, () => [a, a, end]).flat()],
])('at the %s limit nothing more is accepted and the patient is told; undo makes room', (_n, actions) => {
  const s = run(...actions);
  expect(s.full).toBe(true);
  expect(s.points.length).toBeLessThanOrEqual(LIMITS.points);
  expect(currentStops(s).length).toBeLessThanOrEqual(LIMITS.stops);
  expect(new Set(s.points.map((p) => p.stroke)).size).toBeLessThanOrEqual(LIMITS.strokes);
  expect(traceReducer(s, { type: 'undo' }).full).toBe(false);
});

test('a second finger drops only the stroke being drawn', () => {
  const s = run(a, end, b, b, { type: 'strokeCancel' });
  expect(places(s)).toEqual([A.regionId]);
  expect(run(a, { type: 'strokeCancel' })).toEqual(EMPTY);
});

test('one place is not enough to review: it does not mean "does not travel"', () => {
  expect(canReview(run(a))).toBe(false);
  expect(canReview(run(at('none'), at('none')))).toBe(false);
  expect(canReview(run(a, b))).toBe(true);
});

test('a spot with several possible areas must be answered at review: one of them, or Not sure which keeps it unresolved', () => {
  let s = run(a, at('both'), { type: 'review' });
  expect(s.phase).toBe('review');
  expect(canConfirm(s)).toBe(false);
  expect(traceReducer(s, { type: 'confirm' }).phase).toBe('review');
  const key = stopKey(currentStops(s)[1]);
  expect(traceReducer(s, { type: 'choose', key, area: A })).toEqual(s); // not one of its own areas
  const unsure = traceReducer(traceReducer(s, { type: 'choose', key, area: null }), { type: 'confirm' });
  expect(traceOf(unsure, 'male')!.stops[1]).toMatchObject({ regionId: null, resolution: 'ambiguous', chosenByPatient: false });
  s = traceReducer(traceReducer(s, { type: 'choose', key, area: C }), { type: 'confirm' });
  expect(traceOf(s, 'female')).toMatchObject({ state: 'answered', inputMethod: 'drag', bodyModel: 'female', modelVersion: 'body-lite-female', origin: 0, end: 1 });
  expect(traceOf(s, 'female')!.stops[1]).toMatchObject({ regionId: C.regionId, chosenByPatient: true });
});

test('choices are forgotten when the path is changed, so a choice cannot move to another stop', () => {
  let s = run(a, at('both'), { type: 'review' });
  s = traceReducer(s, { type: 'choose', key: stopKey(currentStops(s)[1]), area: C });
  expect(traceReducer(s, { type: 'adjust' }).choices).toEqual({});
});

test('nothing unfinished is ever saved, and "I cannot trace it" is unknown with nothing kept', () => {
  for (const s of [EMPTY, run(a, b), run(a, b, { type: 'review' })]) expect(traceOf(s, 'male')).toBeNull();
  expect(traceOf(run(a, b, { type: 'cannot' }), 'male')).toEqual({ state: 'unknown', inputMethod: null, bodyModel: 'male', modelVersion: 'body-lite',
    points: [], stops: [], origin: null, end: null });
});

test('the list stores areas in order, and no points or mesh names; drawing and the list are not mixed', () => {
  let s = run({ type: 'pick', area: A }, { type: 'pick', area: B }, a);
  expect(s.points).toEqual([]);
  s = traceReducer(traceReducer(s, { type: 'review' }), { type: 'confirm' });
  expect(traceOf(s, 'male')).toMatchObject({ inputMethod: 'list', points: [], origin: 0, end: 1 });
  expect(run(a, { type: 'pick', area: B }).picks).toEqual([]);
});

test('the trace never touches the safety inputs, and a new spot clears it', () => {
  useSession.getState().reset();
  const selection = { regionId: 'knee_left', subRegionId: 'knee_front' as never, point: { x: 0, y: 0, z: 0 }, layer: 'muscle' as const, hitStructure: null };
  useSession.getState().setSelection(selection);
  const before = safetyFingerprint(useSession.getState());
  const chosen = useSession.getState().selection;
  for (const action of [a, b, end, { type: 'review' } as const, { type: 'confirm' } as const]) useTrace.getState().dispatch(action);
  expect(safetyFingerprint(useSession.getState())).toBe(before);
  expect(useSession.getState().selection).toBe(chosen);
  expect(useTrace.getState().trace.phase).toBe('confirmed');
  useSession.getState().setSelection({ ...selection });
  expect(useTrace.getState().trace).toEqual(EMPTY);
});

describe('the drawing queue', () => {
  test('samples closer than the gap are skipped; a few are taken per frame, in order, with the stroke ends', () => {
    const q = newDrawQueue();
    for (const x of [0, 5, 13, 26, 39, 52, 65]) addSample(q, x, 0);
    endStroke(q, 'end');
    const first = takeForFrame(q);
    expect(first.map((i) => (i.kind === 'sample' ? i.x : i.kind))).toEqual([0, 13, 26]);
    expect(first.filter((i) => i.kind === 'sample')).toHaveLength(SAMPLES_PER_FRAME);
    expect([...takeForFrame(q), ...takeForFrame(q)].map((i) => (i.kind === 'sample' ? i.x : i.kind))).toEqual([39, 52, 65, 'end']);
  });
  test('cancelling drops the waiting samples of that stroke only', () => {
    const q = newDrawQueue();
    addSample(q, 0, 0); endStroke(q, 'end'); addSample(q, 50, 0); addSample(q, 70, 0); endStroke(q, 'cancel');
    expect(q.items.map((i) => i.kind)).toEqual(['sample', 'end', 'cancel']);
  });
  test('the queue is capped', () => {
    const q = newDrawQueue();
    for (let i = 0; i < MAX_WAITING + 50; i++) addSample(q, i * 20, 0);
    expect(q.items).toHaveLength(MAX_WAITING);
  });
});
