import { router } from 'expo-router';
import { act, create } from 'react-test-renderer';
import Login from '../src/app/login';
import { setLanguage, t } from '../src/i18n';
import { useServer } from '../src/server/connection';
import { useSettings } from '../src/store/settings';
import { enter, fakeServer, input, press, text } from './support/authScreens';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let request: jest.SpyInstance;
let replace: jest.SpyInstance;
let tree: ReturnType<typeof create>;

beforeEach(async () => {
  request = jest.spyOn(globalThis, 'fetch');
  replace = jest.spyOn(router, 'replace');
  useServer.getState().disconnect();
  useServer.setState({ baseUrl: 'https://demo.example' });
  useSettings.setState({ signedIn: false, consented: false });
  await act(async () => { tree = create(<Login />); });
});
afterEach(() => { act(() => tree.unmount()); request.mockRestore(); replace.mockRestore(); useServer.getState().disconnect(); });

async function signIn() {
  await enter(tree, 'Email', 'a@b.co');
  await enter(tree, 'Password', 'password-123');
  await press(tree, 'Sign in');
}

test('no pre-filled credentials', () => {
  expect(input(tree, 'Email').props.value).toBe('');
  expect(input(tree, 'Password').props.value).toBe('');
});
test.each([
  ['patient', '/consent'],
  ['doctor', '/doctor'],
  ['physiotherapist', '/physio'],
] as const)('a %s login routes to %s by the role the server confirmed', async (role, href) => {
  fakeServer(request, role);
  await signIn();
  expect(useServer.getState().identity?.role).toBe(role);
  expect(useSettings.getState().signedIn).toBe(true);
  expect(replace).toHaveBeenCalledWith(href);
});
test('a consented patient goes home', async () => {
  useSettings.setState({ consented: true });
  fakeServer(request, 'patient');
  await signIn();
  expect(replace).toHaveBeenCalledWith('/home');
});
test('a wrong password shows the plain message and does not sign in', async () => {
  fakeServer(request, 'patient', { loginStatus: 401, code: 'BAD_CREDENTIALS' });
  await signIn();
  expect(text(tree)).toContain('The email or the password is wrong.');
  expect(useSettings.getState().signedIn).toBe(false);
  expect(useServer.getState().identity).toBeNull();
  expect(replace).not.toHaveBeenCalled();
});
test('the server address is hidden until asked for, and editable', async () => {
  expect(input(tree, 'API address')).toBeUndefined();
  expect(text(tree)).not.toContain('Server address'); // no visible control for a patient
  await act(async () => {
    tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.testID === 'dev-server-options')[0].props.onLongPress();
  });
  expect(input(tree, 'API address').props.value).toBe('https://demo.example');
  await enter(tree, 'API address', 'https://other.example');
  expect(useServer.getState().baseUrl).toBe('https://other.example');
});
test('continue offline sets signedIn without any identity or server call', async () => {
  await press(tree, 'Continue offline (demo)');
  expect(useSettings.getState().signedIn).toBe(true);
  expect(useServer.getState().identity).toBeNull();
  expect(request).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith('/');
});
test.each(['ur', 'roman'] as const)('%s: a login error is shown in that language, not in English', async (lang) => {
  setLanguage(lang);
  try {
    await act(async () => { tree.unmount(); });
    await act(async () => { tree = create(<Login />); });
    fakeServer(request, 'patient', { loginStatus: 401, code: 'BAD_CREDENTIALS' });
    await enter(tree, t('login.email'), 'a@b.co');
    await enter(tree, t('login.password'), 'password-123');
    await press(tree, t('login.signIn'));
    expect(text(tree)).toContain(t('authErrors.badCredentials'));
    expect(text(tree)).not.toContain('The email or the password is wrong.');
  } finally { setLanguage('en'); }
});
