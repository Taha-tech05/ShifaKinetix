// The AI chat is attached only to the assessment that is open on this phone and that the server has confirmed.
import { act, create } from 'react-test-renderer';
import Assistant from '../src/app/report/assistant';
import { useServer } from '../src/server/connection';

const mockOpen = jest.fn(async (): Promise<string | null> => null);
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: () => mockOpen() }));
const mockChat = jest.fn();
jest.mock('../src/care/AssistantChat', () => ({ AssistantChat: (p: { intakeId: string | null }) => { mockChat(p.intakeId); return null; } }));
jest.mock('../src/flow/SafeGuard', () => ({ SafeGuard: (p: { children?: unknown }) => p.children }));
jest.mock('../src/components/Screen', () => ({ Screen: (p: { children?: unknown }) => p.children }));
jest.mock('../src/server/roleAccess', () => ({ useRoleApi: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function attachedTo(open: string | null, uploaded: string[]) {
  mockOpen.mockResolvedValue(open);
  useServer.setState({ recentIntakeIds: uploaded });
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<Assistant />); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const last = mockChat.mock.calls[mockChat.mock.calls.length - 1]?.[0];
  act(() => tree.unmount());
  return last;
}
beforeEach(() => { mockChat.mockClear(); });

test('the open assessment, confirmed by the server, is used even when it is not the latest upload', async () => {
  expect(await attachedTo('open-one', ['another', 'open-one'])).toBe('open-one');
});
test('the open assessment has not arrived: the older upload is never used', async () => {
  expect(await attachedTo('open-one', ['older'])).toBeNull();
  expect(mockChat.mock.calls.map((c) => c[0])).not.toContain('older');
});
test('with no open assessment nothing is attached', async () => {
  expect(await attachedTo(null, ['older'])).toBeNull();
});
