// The doctor's annotate mode: structures and spots, type tags, the eighth pin is the last, Send stays off until one pin and a note,
// a failed send keeps everything, and the pinned names wrap inside the bar instead of running off the side.
import './support/mockBody3d';
import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { AnnotateBar, annotateMissing, buildAnnotation, pinFromPick, SPOT_NEAR_M, togglePin, useAnnotateState } from '../src/doctor/AnnotateBar';
import type { AnnotateOnSend, AnnotateState, Pin } from '../src/doctor/AnnotateBar';
import type { PickResult } from '../src/components/body3d/Body3D';
import { ANNOTATION_MAX_PINS, isValidAnnotation } from '../src/chat/annotation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const S = (id: string, layer: 'muscle' | 'bone' = 'muscle'): Pin =>
  ({ kind: 'structure', id, tag: layer, at: { x: 0, y: 1, z: 0 }, placedOn: layer });
const SPOT = (x: number): Pin =>
  ({ kind: 'spot', point: [x, 1.4, 0], regionId: 'shoulder_left', tag: 'area', at: { x, y: 1.4, z: 0 }, placedOn: 'muscle' });
const pick = (meshName: string | null, kind: 'muscle' | 'bone' = 'muscle', x = 0): PickResult => ({ type: 'selection', selection: {
  regionId: 'shoulder_left', subRegionId: 'front' as never, point: { x, y: 1.4, z: 0 },
  hitStructure: meshName ? { meshName, name: meshName, kind } : null, layer: kind } });

test('what is missing before Send', () => {
  expect(annotateMissing(0, '')).toBe('needBoth');
  expect(annotateMissing(0, 'note')).toBe('needPin');
  expect(annotateMissing(1, '   ')).toBe('needNote');
  expect(annotateMissing(1, 'note')).toBeNull();
});

test('a tap toggles a structure; spots toggle by nearness; eight pins in all is the limit', () => {
  let pins: Pin[] = [];
  for (let i = 0; i < ANNOTATION_MAX_PINS - 1; i++) pins = togglePin(pins, S(`m${i}`)).pins;
  pins = togglePin(pins, SPOT(0.1)).pins;
  expect(pins).toHaveLength(ANNOTATION_MAX_PINS);
  const over = togglePin(pins, S('extra', 'bone'));
  expect(over.full).toBe(true);
  expect(over.pins).toHaveLength(ANNOTATION_MAX_PINS);
  expect(togglePin(pins, S('m0')).pins).toHaveLength(ANNOTATION_MAX_PINS - 1);
  expect(togglePin(pins, SPOT(0.1 + SPOT_NEAR_M / 2)).pins).toHaveLength(ANNOTATION_MAX_PINS - 1); // a tap near the spot removes it
});

test('a tap makes a structure pin tagged by its layer, or a spot tagged Area; no structure under a tap makes no structure pin', () => {
  expect(pinFromPick(pick('Deltoid'), 'structure', 'muscle')).toMatchObject({ kind: 'structure', id: 'Deltoid', tag: 'muscle' });
  expect(pinFromPick(pick('Humerus', 'bone'), 'structure', 'bone')).toMatchObject({ kind: 'structure', id: 'Humerus', tag: 'bone' });
  expect(pinFromPick(pick(null), 'structure', 'muscle')).toBeNull();
  expect(pinFromPick(pick(null), 'spot', 'muscle')).toMatchObject({ kind: 'spot', point: [0, 1.4, 0], regionId: 'shoulder_left', tag: 'area' });
  expect(pinFromPick({ type: 'none' }, 'spot', 'muscle')).toBeNull();
});

test('the annotation carries every pin (both layers and spots) in the contract shape', () => {
  const a = buildAnnotation([S('a'), S('b', 'bone'), SPOT(0.1)], 'muscle');
  expect(a).toEqual({ layer: 'muscle', pins: [
    { kind: 'structure', id: 'a', tag: 'muscle' },
    { kind: 'structure', id: 'b', tag: 'bone' },
    { kind: 'spot', point: [0.1, 1.4, 0], regionId: 'shoulder_left', tag: 'area' },
  ] });
  expect(isValidAnnotation(a)).toBe(true);
  expect(buildAnnotation([], 'muscle')).toBeNull();
});

let state!: AnnotateState;
const keep = (s: AnnotateState) => { state = s; };
function Harness({ onSend }: { onSend: AnnotateOnSend }) {
  const s = useAnnotateState(onSend);
  useEffect(() => { keep(s); });
  return <AnnotateBar state={s} layer="muscle" />;
}
/** Merges a style prop (object or nested arrays) into one object. */
const flat = (st: unknown): Record<string, unknown> =>
  (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : st && typeof st === 'object' ? (st as Record<string, unknown>) : {});
const sendDisabled = (tree: ReactTestRenderer) => tree.root.findByProps({ testID: 'annotate-send' }).props.accessibilityState.disabled as boolean;

test('Send is off until one pin and a note; success clears the pins; a failure keeps them with a Retry', async () => {
  const onSend = jest.fn<Promise<void>, Parameters<AnnotateOnSend>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Harness onSend={onSend} />); });
  expect(sendDisabled(tree)).toBe(true);
  expect(JSON.stringify(tree.toJSON())).toContain('Pin at least one structure and write a note');

  await act(async () => { state.pick(pick('Deltoid_muscle'), 'muscle'); });
  expect(sendDisabled(tree)).toBe(true);
  expect(JSON.stringify(tree.toJSON())).toContain('Write a note for the patient');

  await act(async () => { state.setNote('Rest this one.'); });
  expect(sendDisabled(tree)).toBe(false);
  expect(tree.root.findAllByProps({ testID: 'annotate-preview' }).length).toBeGreaterThan(0);

  await act(async () => { await state.send('muscle'); });
  expect(onSend).toHaveBeenCalledWith({ pins: [{ kind: 'structure', id: 'Deltoid_muscle', tag: 'muscle' }], layer: 'muscle' }, 'Rest this one.');
  expect(tree.root.findAllByProps({ testID: 'annotate-failed' }).length).toBeGreaterThan(0);
  expect(state.pins).toHaveLength(1);

  await act(async () => { await state.send('muscle'); });
  expect(onSend).toHaveBeenCalledTimes(2);
  expect(state.pins).toHaveLength(0);
  expect(state.note).toBe('');
  expect(sendDisabled(tree)).toBe(true);
  expect(JSON.stringify(tree.toJSON())).toContain('Annotation sent to the patient.');
});

test('Mark spot pins a point; a missed structure tap says so; the tag can be changed to Joint', async () => {
  const onSend = jest.fn<Promise<void>, Parameters<AnnotateOnSend>>().mockResolvedValue(undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Harness onSend={onSend} />); });

  await act(async () => { state.pick(pick(null), 'muscle'); });
  expect(tree.root.findAllByProps({ testID: 'annotate-missed' }).length).toBeGreaterThan(0);

  await act(async () => { tree.root.findByProps({ testID: 'annotate-mode-spot' }).props.onPress(); });
  await act(async () => { state.pick(pick(null, 'muscle', 0.1), 'muscle'); });
  expect(state.pins).toHaveLength(1);
  expect(state.pins[0]).toMatchObject({ kind: 'spot', tag: 'area' });
  expect(JSON.stringify(tree.toJSON())).toContain('Left Shoulder');

  const key = 'p:0.1,1.4,0';
  await act(async () => { tree.root.findByProps({ testID: `annotate-tag-${key}` }).props.onPress(); });
  await act(async () => { tree.root.findByProps({ testID: `annotate-tag-${key}-joint` }).props.onPress(); });
  expect(state.pins[0].tag).toBe('joint');

  await act(async () => { state.setNote('The joint itself.'); });
  await act(async () => { await state.send('muscle'); });
  expect(onSend).toHaveBeenCalledWith({ layer: 'muscle', pins: [
    { kind: 'spot', point: [0.1, 1.4, 0], regionId: 'shoulder_left', tag: 'joint' },
  ] }, 'The joint itself.');
});

test('pinned names wrap inside the bar: the chip row wraps and a chip is never wider than the bar', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Harness onSend={jest.fn()} />); });
  await act(async () => { state.pick(pick('Supraspinatus_musclel_Generated_Mesh_From_X3D170_with_a_very_long_name'), 'muscle'); });
  const row = flat(tree.root.findByProps({ testID: 'annotate-chips' }).props.style);
  expect(row).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  const chip = tree.root.findByProps({ testID: 'annotate-chips' }).findAll((n) => {
    const st = flat(n.props.style);
    return st.maxWidth === '100%' && st.borderRadius === 22;
  });
  expect(chip.length).toBeGreaterThan(0);
});
