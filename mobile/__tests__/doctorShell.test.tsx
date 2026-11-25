import { act, create } from 'react-test-renderer';
import DoctorHome from '../src/app/doctor';
import { RoleGate } from '../src/server/RoleGate';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import * as expoRouter from 'expo-router';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
const page = () => <RoleGate role="doctor"><DoctorHome /></RoleGate>;
function connect(role: 'patient' | 'doctor' | 'physiotherapist') {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo-doctor', role },
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '' });
}
async function render(el: React.ReactElement) { await act(async () => { tree = create(el); }); }
const press = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];

beforeEach(() => { request = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); useServer.getState().disconnect(); });

describe('doctor shell', () => {
  test('a doctor sees the home with the demo note and identity, and nothing physio', async () => {
    connect('doctor');
    await render(page());
    expect(text()).toContain('Doctor home');
    expect(text()).toContain('Demo only, not for real patients');
    expect(text()).toContain('demo-doctor');
    expect(text()).not.toContain('In development');
    expect(request).not.toHaveBeenCalled();
  });
  test('the cards open the existing screens and the messages area', async () => {
    connect('doctor');
    const push = jest.spyOn(expoRouter.router, 'push');
    await render(page());
    for (const [label, href] of [['Latest cases', '/server/doctor'], ['Audit log', '/server/doctor/audit'], ['Patient messages', '/doctor/threads']]) {
      await act(async () => { press(label).props.onPress(); });
      expect(push).toHaveBeenLastCalledWith(href);
    }
    push.mockRestore();
  });
  test.each([['patient'], ['physiotherapist']] as const)('a %s cannot see the doctor shell', async (role) => {
    connect(role);
    await render(page());
    expect(text()).not.toContain('Doctor home');
    expect(text()).not.toContain('Latest cases');
    expect(text()).toContain('Sign in with a doctor account');
    expect(request).not.toHaveBeenCalled();
  });
  test('sign out calls the store action then goes to /login', async () => {
    connect('doctor');
    const signOut = jest.fn().mockResolvedValue(undefined);
    useServer.setState({ signOut });
    const replace = jest.spyOn(expoRouter.router, 'replace');
    await render(page());
    await act(async () => { press('Sign out').props.onPress(); });
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/login');
    replace.mockRestore();
  });
});
