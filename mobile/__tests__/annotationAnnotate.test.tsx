// The doctor's annotate mode: Send stays off until one pin and a note; the eighth pin is the last; a failed send keeps everything.
import './support/mockBody3d';
import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { AnnotateBar, annotateMissing, buildAnnotation, togglePin, useAnnotateState } from '../src/doctor/AnnotateBar';
import type { AnnotateOnSend, AnnotateState, Pin } from '../src/doctor/AnnotateBar';
import type { PickResult } from '../src/components/body3d/Body3D';
import { ANNOTATION_MAX_PINS } from '../src/chat/annotation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const P = (meshName: string, layer: 'muscle' | 'bone' = 'muscle'): Pin => ({ meshName, point: { x: 0, y: 1, z: 0 }, layer });
const pick = (meshName: string): PickResult => ({ type: 'selection', selection: { regionId: 'shoulder_left', subRegionId: 'front' as never,
  point: { x: 0, y: 1.4, z: 0 }, hitStructure: { meshName, name: meshName, kind: 'muscle' }, layer: 'muscle' } });

test('what is missing before Send', () => {
  expect(annotateMissing(0, '')).toBe('needBoth');
  expect(annotateMissing(0, 'note')).toBe('needPin');
  expect(annotateMissing(1, '   ')).toBe('needNote');
  expect(annotateMissing(1, 'note')).toBeNull();
});

test('a tap toggles a pin and the layer stops at the maximum', () => {
  let pins: Pin[] = [];
  for (let i = 0; i < ANNOTATION_MAX_PINS; i++) pins = togglePin(pins, P(`m${i}`)).pins;
  const over = togglePin(pins, P('extra'));
  expect(over.full).toBe(true);
  expect(over.pins).toHaveLength(ANNOTATION_MAX_PINS);
  expect(togglePin(pins, P('extra', 'bone')).pins).toHaveLength(ANNOTATION_MAX_PINS + 1); // another layer has its own pins
  expect(togglePin(pins, P('m0')).pins).toHaveLength(ANNOTATION_MAX_PINS - 1);
});

test('the annotation carries only the pins of the layer shown', () => {
  expect(buildAnnotation([P('a'), P('b', 'bone')], 'muscle')).toEqual({ structureIds: ['a'], layer: 'muscle' });
  expect(buildAnnotation([], 'muscle')).toBeNull();
});

let state!: AnnotateState;
const keep = (s: AnnotateState) => { state = s; };
function Harness({ onSend }: { onSend: AnnotateOnSend }) {
  const s = useAnnotateState(onSend);
  useEffect(() => { keep(s); });
  return <AnnotateBar state={s} layer="muscle" />;
}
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
  expect(onSend).toHaveBeenCalledWith({ structureIds: ['Deltoid_muscle'], layer: 'muscle' }, 'Rest this one.');
  expect(tree.root.findAllByProps({ testID: 'annotate-failed' }).length).toBeGreaterThan(0);
  expect(state.pins).toHaveLength(1);

  await act(async () => { await state.send('muscle'); });
  expect(onSend).toHaveBeenCalledTimes(2);
  expect(state.pins).toHaveLength(0);
  expect(state.note).toBe('');
  expect(sendDisabled(tree)).toBe(true);
  expect(JSON.stringify(tree.toJSON())).toContain('Annotation sent to the patient.');
});
