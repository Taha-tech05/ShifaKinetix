// Tapping in order, whole gestures for cancel and undo, and the list when the 3D body fails. The reducer is the real one; the
// snapping of a point is replaced so that every sample is a place of its own.
import { act, create } from 'react-test-renderer';
import { setLanguage, t } from '../src/i18n';
import { EMPTY, LIMITS, strokeKinds, traceReducer } from '../src/trace/state';
import type { TraceAction, TraceState } from '../src/trace/state';
import { useTrace } from '../src/trace/store';
import { TraceControls } from '../src/trace/TraceControls';

jest.mock('../src/trace/snap', () => ({ snapPoint: (p: { x: number }) => (
  { regionId: 'knee_right', subRegionId: `part${p.x}`, zoneId: null, resolution: 'sub_region' }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const at = (x: number): TraceAction => ({ type: 'sample', hit: { point: { x, y: 0, z: 0 }, meshName: 'm', layer: 'muscle' }, sex: 'male' });
const off: TraceAction = { type: 'sample', hit: null, sex: 'male' };
const end: TraceAction = { type: 'strokeEnd' };
const run = (...actions: TraceAction[]) => actions.reduce(traceReducer, EMPTY as TraceState);
const taps = (n: number) => Array.from({ length: n }, (_, i) => [at(i), end]).flat();

test('twelve places can be tapped in order, more than the eight drawn strokes, and the thirteenth is refused with a notice', () => {
  const twelve = run(...taps(LIMITS.taps));
  expect(LIMITS.taps).toBe(12);
  expect(twelve.points).toHaveLength(12);
  expect(twelve.full).toBe(false);
  const more = traceReducer(twelve, at(99));
  expect(more.points).toEqual(twelve.points); // the end of the path is never silently dropped
  expect(more.full).toBe(true);
});

test('drawn strokes keep their own limit of eight', () => {
  const lines = (n: number) => Array.from({ length: n }, () => [at(1), at(1), end]).flat();
  const eight = run(...lines(LIMITS.strokes));
  expect(strokeKinds(eight.points)).toEqual({ taps: 0, drawn: 8 });
  const ninth = run(...lines(LIMITS.strokes), at(2), at(3));
  expect(ninth.full).toBe(true);
  // nothing of the refused line stays, not even its first sample as a tap
  expect(ninth.points).toEqual(eight.points);
  expect(strokeKinds(ninth.points)).toEqual({ taps: 0, drawn: 8 });
});

test.each([
  ['still off the body', [at(1), at(2), end, at(3), at(4), off] as TraceAction[]],
  ['back on the body', [at(1), at(2), end, at(3), off, at(5), at(6)] as TraceAction[]],
])('a second finger drops everything this gesture drew (%s) and nothing before it', (_n, actions) => {
  const cancelled = traceReducer(run(...actions), { type: 'strokeCancel' });
  expect(cancelled.points.map((p) => p.x)).toEqual([1, 2]);
});

test('Undo takes the whole last gesture, also after it slipped off the body', () => {
  const s = run(at(1), end, at(3), off, at(5), end);
  expect(traceReducer(s, { type: 'undo' }).points.map((p) => p.x)).toEqual([1]);
  expect(traceReducer(run(at(1), off, at(2), end), { type: 'undo' })).toEqual(EMPTY);
});

describe('when the 3D body cannot be shown', () => {
  let tree: ReturnType<typeof create>;
  const dump = () => JSON.stringify(tree.toJSON());
  beforeEach(async () => {
    setLanguage('en');
    useTrace.getState().reset();
    await act(async () => { tree = create(<TraceControls onDone={() => undefined} onSkip={() => undefined} />); });
  });
  afterEach(() => act(() => tree.unmount()));

  test('the list is used, and drawing is not offered', async () => {
    expect(dump()).toContain(t('trace.draw'));
    await act(async () => { useTrace.getState().setBodyFailed(true); });
    expect(dump()).toContain(t('trace.pickArea'));
    expect(dump()).not.toContain(t('trace.drawInstead'));
  });

  test('a half-drawn path is cleared, so that the list can be used', async () => {
    await act(async () => { useTrace.getState().dispatch(at(1)); useTrace.getState().dispatch(end); });
    await act(async () => { useTrace.getState().setBodyFailed(true); });
    expect(useTrace.getState().trace.points).toEqual([]);
    expect(dump()).toContain(t('trace.pickArea'));
  });
});
