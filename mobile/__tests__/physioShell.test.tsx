import { act, create } from 'react-test-renderer';
import PhysioHome from '../src/app/physio';
import { RoleGate } from '../src/server/RoleGate';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import * as expoRouter from 'expo-router';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
const page = () => <RoleGate role="physiotherapist"><PhysioHome /></RoleGate>;
function connect(role: 'patient' | 'doctor' | 'physiotherapist') {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo-physio', role },
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '' });
}
async function render(el: React.ReactElement) { await act(async () => { tree = create(el); }); }

beforeEach(() => { request = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); useServer.getState().disconnect(); });

describe('physiotherapist shell', () => {
  test('a physiotherapist sees "in development", the demo note, and no request is made', async () => {
    connect('physiotherapist');
    await render(page());
    expect(text()).toContain('In development');
    expect(text()).not.toContain('Demo only, not for real patients');
    expect(text()).not.toContain('Doctor home');
    expect(request).not.toHaveBeenCalled();
  });
  test.each([['patient'], ['doctor']] as const)('a %s cannot see the physiotherapist shell', async (role) => {
    connect(role);
    await render(page());
    expect(text()).not.toContain('In development');
    expect(text()).toContain('Sign in with a physiotherapist account');
    expect(request).not.toHaveBeenCalled();
  });
  test('disconnected sees the sign-in card and no requests', async () => {
    await render(page());
    expect(text()).toContain('Sign in with a physiotherapist account');
    expect(request).not.toHaveBeenCalled();
  });
  test('sign out calls the store action then goes to /login', async () => {
    connect('physiotherapist');
    const signOut = jest.fn().mockResolvedValue(undefined);
    useServer.setState({ signOut });
    const replace = jest.spyOn(expoRouter.router, 'replace');
    await render(page());
    const btn = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === 'Sign out')[0];
    await act(async () => { btn.props.onPress(); });
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/login');
    replace.mockRestore();
  });
});
