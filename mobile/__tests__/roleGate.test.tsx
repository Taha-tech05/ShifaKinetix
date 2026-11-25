import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import DoctorLayout from '../src/app/doctor/_layout';
import PhysioLayout from '../src/app/physio/_layout';
import { useServer } from '../src/server/connection';
import { RoleGate } from '../src/server/RoleGate';
import { ApiClient } from '../src/storage/apiClient';
import type { Role } from '../src/storage/roles';
import * as expoRouter from 'expo-router';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
function connect(role: Role) {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo', role },
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '' });
}
async function render(el: React.ReactElement) { await act(async () => { tree = create(el); }); }

beforeEach(() => { request = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); useServer.getState().disconnect(); });

describe('RoleGate', () => {
  test.each([['doctor'], ['physiotherapist']] as const)('children show for a server-confirmed %s', async (role) => {
    connect(role);
    await render(<RoleGate role={role}><Text>SECRET-CONTENT</Text></RoleGate>);
    expect(text()).toContain('SECRET-CONTENT');
  });
  test.each([
    ['doctor', 'patient'], ['doctor', 'physiotherapist'], ['physiotherapist', 'patient'], ['physiotherapist', 'doctor'],
  ] as const)('a %s gate shows only the sign-in card to a %s and requests nothing', async (role, as) => {
    connect(as);
    await render(<RoleGate role={role}><Text>SECRET-CONTENT</Text></RoleGate>);
    expect(text()).not.toContain('SECRET-CONTENT');
    expect(text()).toContain(`Sign in with a ${role} account`);
    expect(request).not.toHaveBeenCalled();
  });
  test('disconnected: the sign-in card, no requests', async () => {
    await render(<RoleGate role="doctor"><Text>SECRET-CONTENT</Text></RoleGate>);
    expect(text()).not.toContain('SECRET-CONTENT');
    expect(text()).toContain('Sign in with a doctor account');
    expect(request).not.toHaveBeenCalled();
  });
  test('a role that is only claimed, not confirmed (no api), is not enough', async () => {
    useServer.setState({ status: 'connected', identity: { id: 'x', role: 'doctor' }, api: null });
    await render(<RoleGate role="doctor"><Text>SECRET-CONTENT</Text></RoleGate>);
    expect(text()).not.toContain('SECRET-CONTENT');
  });
  test('the sign-in button goes to /login', async () => {
    const replace = jest.spyOn(expoRouter.router, 'replace');
    await render(<RoleGate role="doctor"><Text>x</Text></RoleGate>);
    const btn = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === 'Go to sign in')[0];
    await act(async () => { btn.props.onPress(); });
    expect(replace).toHaveBeenCalledWith('/login');
    replace.mockRestore();
  });
  test.each([['doctor', DoctorLayout], ['physio', PhysioLayout]] as const)('the %s layout blocks a patient', async (_n, Layout) => {
    connect('patient');
    await render(<Layout />);
    expect(text()).toContain('Sign in with a');
    expect(request).not.toHaveBeenCalled();
  });
});
