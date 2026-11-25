import { router } from 'expo-router';
import { act, create } from 'react-test-renderer';
import Register from '../src/app/register';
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
  await act(async () => { tree = create(<Register />); });
});
afterEach(() => { act(() => tree.unmount()); request.mockRestore(); replace.mockRestore(); useServer.getState().disconnect(); });

const registerBody = () => {
  const call = request.mock.calls.find((c) => String(c[0]).endsWith('/auth/register'));
  return call ? JSON.parse(call[1].body as string) as Record<string, unknown> : null;
};
async function fill() {
  await enter(tree, 'Email', 'a@b.co');
  await enter(tree, 'Password', 'password-123');
}

test('shows the password rule and no pre-filled values', () => {
  expect(text(tree)).toContain('8 to 128');
  expect(input(tree, 'Email').props.value).toBe('');
  expect(input(tree, 'Invite code')).toBeUndefined();
});
test('a patient sign-up sends no role and no invite code, then routes to consent', async () => {
  fakeServer(request, 'patient');
  await fill();
  await enter(tree, 'Your name (optional)', 'Sam');
  await press(tree, 'Create account');
  const body = registerBody();
  expect(body).toEqual({ email: 'a@b.co', password: 'password-123', displayName: 'Sam' });
  expect(body).not.toHaveProperty('role');
  expect(replace).toHaveBeenCalledWith('/consent');
});
test('the invite code is sent only when the staff toggle is on, and still no role', async () => {
  fakeServer(request, 'doctor');
  await fill();
  await press(tree, 'I am a doctor or physiotherapist');
  await enter(tree, 'Invite code', 'DOC-123');
  await press(tree, 'Create account');
  const body = registerBody();
  expect(body?.inviteCode).toBe('DOC-123');
  expect(body).not.toHaveProperty('role');
  expect(replace).toHaveBeenCalledWith('/doctor');
});
test('a typed invite code is dropped when the toggle is switched off again', async () => {
  fakeServer(request, 'patient');
  await fill();
  const toggle = 'I am a doctor or physiotherapist';
  await press(tree, toggle);
  await enter(tree, 'Invite code', 'DOC-123');
  await press(tree, toggle);
  await press(tree, 'Create account');
  expect(registerBody()).not.toHaveProperty('inviteCode');
});
test('a physiotherapist sign-up routes to /physio', async () => {
  fakeServer(request, 'physiotherapist');
  await fill();
  await press(tree, 'I am a doctor or physiotherapist');
  await enter(tree, 'Invite code', 'PHYSIO-1');
  await press(tree, 'Create account');
  expect(replace).toHaveBeenCalledWith('/physio');
});
test.each([
  ['EMAIL_TAKEN', 409, 'An account with this email already exists.'],
  ['INVITE_CODE_INVALID', 400, 'That invite code is not valid.'],
  ['PASSWORD_INVALID', 400, 'Choose a password of 8 to 128 characters'],
])('%s shows plain words and does not sign in', async (code, status, words) => {
  fakeServer(request, 'patient', { loginStatus: status, code });
  await fill();
  await press(tree, 'Create account');
  expect(text(tree)).toContain(words);
  expect(useSettings.getState().signedIn).toBe(false);
  expect(replace).not.toHaveBeenCalled();
});
