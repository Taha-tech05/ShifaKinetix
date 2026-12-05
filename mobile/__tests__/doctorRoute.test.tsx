// /report/doctor opened from a check-in acts on the assessment that was checked, never on whichever was sent last.
import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import Doctor from '../src/app/report/doctor';
import { useServer } from '../src/server/connection';
import { useSession } from '../src/store/session';

const mockProps = jest.fn();
jest.mock('../src/care/ConnectDoctor', () => ({ ConnectDoctor: (p: Record<string, unknown>) => { mockProps(p); return null; } }));
jest.mock('../src/components/Screen', () => ({ Screen: (p: { children?: unknown }) => p.children }));
jest.mock('../src/server/roleAccess', () => ({ useRoleApi: () => null }));
jest.mock('../src/server/serverStop', () => ({ useCurrentServerStop: () => null }));
// the open assessment that the server confirmed (src/care/useOpenUploadedIntake.ts): here the latest upload
jest.mock('../src/care/useOpenUploadedIntake', () => ({ useOpenUploadedIntake: () => 'latest-upload' }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function render(params: Record<string, string>) {
  const spy = jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue(params as never);
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(<Doctor />); });
  const props = mockProps.mock.calls[mockProps.mock.calls.length - 1][0];
  act(() => tree.unmount());
  spy.mockRestore();
  return props;
}

beforeEach(() => { mockProps.mockClear(); useSession.getState().reset(); useServer.setState({ recentIntakeIds: ['latest-upload'] }); });

test('without a check-in: the latest upload, judged by the open assessment', () => {
  useSession.setState({ gateVerdict: 'RED_FLAG' });
  expect(render({})).toMatchObject({ intakeId: 'latest-upload', urgent: true, named: false, unsentCheckIn: false });
});

test('from a check-in: the checked assessment with its own result, not that of the open one', () => {
  useSession.setState({ gateVerdict: 'RED_FLAG' });
  expect(render({ intake: 'older-a', urgent: '0', checkIn: 'sent' })).toMatchObject({ intakeId: 'older-a', urgent: false, named: true, unsentCheckIn: false });
  expect(render({ intake: 'older-a', urgent: '1', checkIn: 'unsent' })).toMatchObject({ intakeId: 'older-a', urgent: true, named: true, unsentCheckIn: true });
});

test('a named assessment with no delivery state counts as not sent', () => {
  expect(render({ intake: 'older-a' })).toMatchObject({ unsentCheckIn: true });
});
