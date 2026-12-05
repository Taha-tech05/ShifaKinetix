// The patient's doctor thread draws a doctor's annotated reply as the 3D annotation card; plain replies stay bubbles.
import './support/mockBody3d';
import { act, create } from 'react-test-renderer';
import { MyCareThread } from '../src/care/MyCareThread';
import { ApiClient } from '../src/storage/apiClient';
import { CHAT_PAGE_DOCTOR, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The words on screen (text children and accessibility labels), not style values such as maxWidth '88%'. */
const words = (node: unknown): string => {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(words).join(' ');
  if (!node || typeof node !== 'object') return '';
  const n = node as { props?: { accessibilityLabel?: string }; children?: unknown };
  return [n.props?.accessibilityLabel ?? '', words(n.children)].join(' ');
};

let tree: ReturnType<typeof create>;
const client = (fn: jest.Mock) => new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200);

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const PAGE = {
  ...CHAT_PAGE_DOCTOR,
  messages: [...CHAT_PAGE_DOCTOR.messages, { id: 4, role: 'doctor', kind: 'message', text: 'These two muscles are the ones to rest.',
    meta: { annotation: { pins: [{ kind: 'structure', id: 'Deltoid_muscle', tag: 'muscle' }, { kind: 'structure', id: 'Supraspinatus_muscle_left', tag: 'muscle' }], layer: 'muscle' } }, at: '2026-01-01T00:06:00Z' }],
  lastId: 4, lastDoctorMessageId: 4,
};

test('an annotated doctor reply is the annotation card with the names and the note; the plain reply stays', async () => {
  const f = jest.fn(async () => json(PAGE));
  await act(async () => { tree = create(<MyCareThread api={client(f)} intakeId="demo-chat-1" focused pollMs={15000} />); });
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
  const out = JSON.stringify(tree.toJSON());
  expect(tree.root.findAllByProps({ testID: 'annotation-4' }).length).toBeGreaterThan(0);
  expect(out).toContain('3D annotation from your doctor');
  expect(out).toContain('These two muscles are the ones to rest.');
  expect(out).toContain('Deltoid Muscle');
  expect(out).toContain('Please come to the clinic tomorrow.');
  expect(words(tree.toJSON())).not.toMatch(/\d+\s*%|(injured|torn|diagnosed)/i);
  await act(async () => { tree.unmount(); });
});

test('a malformed annotation falls back to the plain bubble', async () => {
  const bad = { ...PAGE, messages: PAGE.messages.map((m) => (m.id === 4 ? { ...m, meta: { annotation: { pins: [], layer: 'muscle' } } } : m)) };
  const f = jest.fn(async () => json(bad));
  await act(async () => { tree = create(<MyCareThread api={client(f)} intakeId="demo-chat-1" focused pollMs={15000} />); });
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
  expect(tree.root.findAllByProps({ testID: 'annotation-4' })).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('These two muscles are the ones to rest.');
  await act(async () => { tree.unmount(); });
});
