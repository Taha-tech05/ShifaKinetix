// The pain trace controls: the list path end to end, the review, and the switch.
import { act, create } from 'react-test-renderer';
import { setLanguage, t } from '../src/i18n';
import { regionLabel } from '../src/regions/labels';
import { mapOf } from '../src/regions/maps';
import { painTraceEnabled } from '../src/trace/flag';
import { traceOf } from '../src/trace/state';
import { useTrace } from '../src/trace/store';
import { TraceControls } from '../src/trace/TraceControls';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const buttons = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const press = async (label: string) => {
  const b = buttons(label)[0];
  if (!b) throw new Error(`no button ${label}`);
  expect(b.props.disabled).toBeFalsy();
  await act(async () => { b.props.onPress(); });
};
const done = jest.fn();
const skip = jest.fn();
beforeEach(async () => {
  setLanguage('en'); done.mockClear(); skip.mockClear(); useTrace.getState().reset();
  await act(async () => { tree = create(<TraceControls onDone={done} onSkip={skip} />); });
});
afterEach(() => act(() => tree.unmount()));

const knee = mapOf('knee');
const kneeRight = knee.regions.find((r) => r.id === 'knee_right')!;
const parts = knee.subRegions.filter((s) => (kneeRight.subRegions[s.id] ?? []).length > 0).slice(0, 2);

test('the list: pick two areas, check the path with its ends named in words, confirm, continue', async () => {
  await press(t('trace.listInstead'));
  for (const part of parts) {
    await press(kneeRight.labels.en);
    await press(part.labels.en);
  }
  await press(t('trace.review'));
  expect(dump()).toContain(`1. ${regionLabel('knee_right', parts[0].id)} (start)`);
  expect(dump()).toContain(`2. ${regionLabel('knee_right', parts[1].id)} (end)`);
  expect(traceOf(useTrace.getState().trace, 'male')).toBeNull(); // not saved before the patient confirms
  await press(t('trace.confirm'));
  expect(traceOf(useTrace.getState().trace, 'male')).toMatchObject({ state: 'answered', inputMethod: 'list', points: [] });
  await press(t('common.continue'));
  expect(done).toHaveBeenCalled();
});

test('with one place the path cannot be checked yet; skipping is always there', async () => {
  expect(buttons(t('trace.review'))[0].props.disabled).toBe(true);
  await press(t('trace.skip'));
  expect(skip).toHaveBeenCalled();
});

test('"I cannot trace it" records unknown and still lets the patient go on', async () => {
  await press(t('trace.cannot'));
  expect(traceOf(useTrace.getState().trace, 'male')!.state).toBe('unknown');
  await press(t('common.continue'));
  expect(done).toHaveBeenCalled();
});

test('draw and turn, and the four view buttons; turning leaves draw mode', async () => {
  for (const key of ['trace.draw', 'trace.turn', 'trace.front', 'trace.back', 'trace.rightSide', 'trace.leftSide'] as const) expect(buttons(t(key))).toHaveLength(1);
  await press(t('trace.back'));
  expect(useTrace.getState()).toMatchObject({ drawing: false, turn: { yaw: Math.PI } });
  await press(t('trace.draw'));
  expect(useTrace.getState().drawing).toBe(true);
});

test('the screen names areas only: no muscle name, no score, no condition', async () => {
  await press(t('trace.listInstead'));
  await press(kneeRight.labels.en);
  expect(dump().toLowerCase()).not.toMatch(/muscle|score|probab|diagnos|injur|torn/);
});

test('the switch is on unless the build turns it off', () => {
  const before = process.env.EXPO_PUBLIC_PAIN_TRACE;
  delete process.env.EXPO_PUBLIC_PAIN_TRACE;
  expect(painTraceEnabled()).toBe(true);
  process.env.EXPO_PUBLIC_PAIN_TRACE = '0';
  expect(painTraceEnabled()).toBe(false);
  process.env.EXPO_PUBLIC_PAIN_TRACE = before;
});
