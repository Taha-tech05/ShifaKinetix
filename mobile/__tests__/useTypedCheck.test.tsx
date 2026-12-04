// Typing is only offered where the server's matcher can take the question: the fixed safety questions (it answers 422 for others).
import { act, create } from 'react-test-renderer';
import { useTypedCheck } from '../src/chat/live/useTypedCheck';
import { useSettings } from '../src/store/settings';
import type { ChatQuestion } from '../src/chat/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const question = (type: ChatQuestion['type'], input?: ChatQuestion['input']) =>
  ({ id: 'q', type, input, text: 't', options: [], allow_free_text: true, allow_skip: false, needs_body: false }) as ChatQuestion;

function reason(active: boolean, q: ChatQuestion) {
  let found: string | null = null;
  function Probe() { found = useTypedCheck(active, q, 'shoulder_right'); return null; }
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(<Probe />); });
  act(() => tree.unmount());
  return found;
}

test.each(['basics', 'narrowing', 'movement'] as const)('a %s question is never offered typing', (type) => {
  expect(reason(true, question(type))).toBe('care.typedOffNotForThis');
});

test.each(['numeric', 'multi'] as const)('a safety question answered by a %s input is not offered typing either', (input) => {
  expect(reason(true, question('red_flag', input))).toBe('care.typedOffNotForThis');
});

test('a safety question goes on to the usual checks (here: not signed in)', () => {
  expect(reason(true, question('red_flag'))).toBe('care.typedOffNotConnected');
});

test('where typed text is not allowed at all, nothing is said', () => {
  expect(reason(false, question('basics'))).toBeNull();
});

test.each(['ur', 'roman'] as const)('%s app language keeps red-flag typing off while screening is English-only', (language) => {
  useSettings.setState({ language });
  expect(reason(true, question('red_flag'))).toBe('care.typedOffLanguage');
  useSettings.setState({ language: null });
});
