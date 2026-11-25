import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { WriteInRow } from '../src/chat/live/WriteInRow';
import { useWriteIn } from '../src/chat/live/writeInFlow';
import type { WriteInEntry } from '../src/chat/live/writeInFlow';
import { t } from '../src/i18n';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const q = { id: 'Q', type: 'basics', text: 't', options: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }], allow_free_text: true, allow_skip: false, needs_body: false };
const base = { id: 1, questionId: 'Q', text: 'my words', question: q, match: null, notice: null } as unknown as WriteInEntry;
const render = (e: WriteInEntry) => { let tree!: ReturnType<typeof create>; act(() => { tree = create(createElement(WriteInRow, { entry: e })); }); return tree; };
const labels = (tree: ReturnType<typeof create>) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable').map((n) => n.props.accessibilityLabel);

beforeEach(() => useWriteIn.getState().reset());

it('a proposal shows "Did you mean this?" with Yes (the proposed option), Change and None of these, and answers nothing by itself', () => {
  const tree = render({ ...base, status: 'pending', match: { optionId: 'no', confidence: 0.9, needsConfirm: true, redFlagHit: false } });
  const text = JSON.stringify(tree.toJSON());
  expect(text).toContain(t('chat.confirmTitle'));
  expect(labels(tree)).toEqual(expect.arrayContaining([`${t('chat.confirmYes')}: No`, t('chat.confirmChange'), t('chat.confirmNone')]));
});

it('a danger hit shows only the fixed escalation prompt', () => {
  const tree = render({ ...base, status: 'escalation', match: { optionId: 'yes', confidence: 1, needsConfirm: true, redFlagHit: true } });
  expect(JSON.stringify(tree.toJSON())).toContain(t('urgent.title'));
  expect(labels(tree)).not.toContain(t('chat.confirmChange'));
});

it('a finished entry shows the plain sentence', () => {
  const tree = render({ ...base, status: 'done', notice: 'care.matchOffline' });
  expect(JSON.stringify(tree.toJSON())).toContain(t('care.matchOffline'));
});
