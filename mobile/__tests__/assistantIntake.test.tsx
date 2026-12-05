// The AI chat is attached only to the assessment that is open on this phone and that the server has confirmed.
import { act, create } from 'react-test-renderer';
import { AiPanel } from '../src/handoff/AiPanel';
import { useServer } from '../src/server/connection';
import { useSession } from '../src/store/session';

const mockOpen = jest.fn(async (): Promise<string | null> => null);
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: () => mockOpen() }));
const mockChat = jest.fn();
const mockType = jest.fn();
jest.mock('../src/care/AssistantChat', () => ({
  AssistantChat: (p: { intakeId: string | null; structureType?: string | null }) => { mockChat(p.intakeId); mockType(p.structureType); return null; },
}));
jest.mock('../src/server/roleAccess', () => ({ useRoleApi: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function attachedTo(open: string | null, uploaded: string[]) {
  mockOpen.mockResolvedValue(open);
  useServer.setState({ recentIntakeIds: uploaded });
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<AiPanel />); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const last = mockChat.mock.calls[mockChat.mock.calls.length - 1]?.[0];
  act(() => tree.unmount());
  return last;
}
beforeEach(() => {
  mockChat.mockClear();
  mockType.mockClear();
  useSession.setState({ liveState: null });
  useSession.setState({ gateVerdict: 'SAFE', gateOutput: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] } });
});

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

// Taha's decision (2026-12-05): a structure step that ended on a joint, bone or nerve starts the AI chat with that type, so the chat
// asks its follow-up questions first. A muscle or unclear result sends none.
test.each([['BONE', 'BONE'], ['JOINT_CAPSULE', 'JOINT_CAPSULE'], ['NERVE_NECK', 'NERVE_NECK'], ['UNCLEAR', null]])(
  'a structure result of %s gives the chat %s', async (categoryResult, expected) => {
    useSession.setState({ liveState: { outcome: 'category', categoryResult } as never });
    await attachedTo('open-one', ['open-one']);
    expect(mockType.mock.calls[mockType.mock.calls.length - 1][0]).toBe(expected);
  });
test('a muscle result gives the chat no structure type', async () => {
  useSession.setState({ liveState: { outcome: 'muscle', categoryResult: null } as never });
  await attachedTo('open-one', ['open-one']);
  expect(mockType.mock.calls[mockType.mock.calls.length - 1][0]).toBeNull();
});
