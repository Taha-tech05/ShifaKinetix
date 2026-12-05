// A doctor's 3D annotation in the chat (Taha's decision, 2026-12-05): names and the note only, never a level, score or diagnosis word.
import './support/mockBody3d';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { AnnotationCard, annotationName } from '../src/chat/AnnotationCard';
import type { Annotation } from '../src/chat/annotation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The words on screen (text children and accessibility labels), not style values such as maxWidth '88%'. */
const words = (node: unknown): string => {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(words).join(' ');
  if (!node || typeof node !== 'object') return '';
  const n = node as { props?: { accessibilityLabel?: string }; children?: unknown };
  return [n.props?.accessibilityLabel ?? '', words(n.children)].join(' ');
};

const ANNOTATION: Annotation = { pins: [
  { kind: 'structure', id: 'Supraspinatus_muscle_left', tag: 'tendon' },
  { kind: 'structure', id: 'Deltoid_muscle', tag: 'muscle' },
  { kind: 'spot', point: [0.18, 1.42, 0.02], regionId: 'shoulder_left', tag: 'joint' },
], layer: 'muscle' };
const render = async (mine = false) => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AnnotationCard annotation={ANNOTATION} note="Keep the arm below shoulder height." mine={mine} />); });
  return tree;
};

test('patient card: header, every pinned name and the note', async () => {
  const tree = await render();
  const out = JSON.stringify(tree.toJSON());
  expect(out).toContain('3D annotation from your doctor');
  for (const p of ANNOTATION.pins) if (p.kind === 'structure') expect(out).toContain(annotationName(p.id));
  expect(out).toContain('Tendon');
  expect(out).toContain('Joint');
  expect(out).toContain('Left Shoulder');
  expect(out).toContain('Keep the arm below shoulder height.');
  expect(out).toContain('View in 3D');
});

test('never a percentage, a level, a score or a diagnosis word', async () => {
  const out = words((await render()).toJSON());
  expect(out).toContain('Keep the arm');
  expect(out).not.toMatch(/%/);
  expect(out).not.toMatch(/\b(High|Medium|Low|score|confidence|injured|torn|diagnosed)\b/i);
});

test('doctor side reads "3D annotation sent"', async () => {
  const out = JSON.stringify((await render(true)).toJSON());
  expect(out).toContain('3D annotation sent');
});

test('names are readable, not raw mesh ids', () => {
  expect(annotationName('Supraspinatus_muscle_left')).not.toContain('_');
});
