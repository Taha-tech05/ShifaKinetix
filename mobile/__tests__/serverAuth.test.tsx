import { act, create } from 'react-test-renderer';
import { useServer } from '../src/server/connection';
import { useRoleApi } from '../src/server/roleAccess';
import { useSettings } from '../src/store/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The connection store with the real account routes (mocked HTTP). Demo only, draft.
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
let request: jest.SpyInstance;
const URL = 'https://demo.example';
const calls = () => request.mock.calls.map(([u, i]) => `${i?.method ?? 'GET'} ${String(u).replace(URL, '')}`);

/** The server: the account's role is fixed per account; /auth/me tells the truth whatever /auth/login said. */
function server(opts: { login?: { role: string; status?: number; code?: string }; me?: { role: string } } = {}) {
  request.mockImplementation(async (u: string) => {
    if (u.endsWith('/health')) return json({ status: 'ok' });
    if (u.endsWith('/auth/register') || u.endsWith('/auth/login')) {
      const l = opts.login ?? { role: 'patient' };
      return l.status && l.status !== 200 ? json({ detail: { code: l.code } }, l.status) : json({ token: 't-1', user: { id: 'u_1', role: l.role } });
    }
    if (u.endsWith('/auth/me')) return json({ id: 'u_1', role: (opts.me ?? opts.login ?? { role: 'patient' }).role });
    if (u.endsWith('/auth/logout')) return json({ status: 'signed_out' });
    return json({}, 404);
  });
}
beforeEach(() => {
  request = jest.spyOn(globalThis, 'fetch');
  useServer.getState().disconnect();
  useSettings.setState({ signedIn: false, consented: false });
});
afterEach(() => { request.mockRestore(); useServer.getState().disconnect(); });

test.each(['patient', 'doctor', 'physiotherapist'] as const)('login as %s: the identity is the one /auth/me confirms, and the app is entered', async (role) => {
  server({ login: { role } });
  await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  expect(useServer.getState()).toMatchObject({ status: 'connected', identity: { id: 'u_1', role } });
  expect(useSettings.getState().signedIn).toBe(true);
  expect(calls()).toEqual(['GET /health', 'POST /auth/login', 'GET /auth/me']);
});

test('if /auth/me disagrees with the sign-in answer, /auth/me wins', async () => {
  server({ login: { role: 'doctor' }, me: { role: 'patient' } });
  await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  expect(useServer.getState().identity?.role).toBe('patient');
});

test('register is a patient sign-up and enters the app, and sends no role', async () => {
  server();
  await useServer.getState().register(URL, { email: 'a@b.co', password: 'pw-12345' });
  expect(useServer.getState().identity?.role).toBe('patient');
  expect(useSettings.getState().signedIn).toBe(true);
  const sent = request.mock.calls.find(([u]) => String(u).endsWith('/auth/register'))![1].body;
  expect(JSON.parse(sent)).not.toHaveProperty('role');
});

test.each([[401, 'BAD_CREDENTIALS', 'wrong'], [429, 'ACCOUNT_LOCKED', 'Too many'], [403, 'INVITE_CODE_INVALID', 'invite code']] as const)(
  'a refusal (%i %s) leaves the app signed out with a plain message', async (status, code, words) => {
    server({ login: { role: 'patient', status, code } });
    await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
    expect(useServer.getState()).toMatchObject({ status: 'disconnected', identity: null, api: null });
    expect(useServer.getState().error).toContain(words);
    expect(useSettings.getState().signedIn).toBe(false);
  });

test('a server that is not answering does not sign anyone in', async () => {
  request.mockRejectedValue(new Error('network'));
  await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  expect(useServer.getState().status).toBe('disconnected');
  expect(useSettings.getState().signedIn).toBe(false);
});

test('an older attempt that answers late is dropped', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  request.mockImplementation(async (u: string) => {
    if (u.endsWith('/health')) { await gate; return json({ status: 'ok' }); }
    if (u.endsWith('/auth/login')) return json({ token: 't-old', user: { id: 'u_old', role: 'doctor' } });
    if (u.endsWith('/auth/me')) return json({ id: 'u_old', role: 'doctor' });
    return json({}, 404);
  });
  const slow = useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  useServer.getState().disconnect();                 // a newer action: the slow answer must not connect anyone
  release();
  await slow;
  expect(useServer.getState().status).toBe('disconnected');
});

test('sign out ends the server session, drops the connection and leaves the app', async () => {
  server({ login: { role: 'patient' } });
  await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  await useServer.getState().signOut();
  expect(calls()).toContain('POST /auth/logout');
  expect(useServer.getState()).toMatchObject({ status: 'disconnected', api: null, identity: null });
  expect(useSettings.getState()).toMatchObject({ signedIn: false, consented: false });
});

test('sign out still signs out on the phone when the server cannot be reached', async () => {
  server({ login: { role: 'patient' } });
  await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  request.mockRejectedValue(new Error('offline'));
  await useServer.getState().signOut();
  expect(useServer.getState().api).toBeNull();
  expect(useSettings.getState().signedIn).toBe(false);
});

test('useRoleApi gives the connection only for the role the server confirmed', async () => {
  server({ login: { role: 'physiotherapist' } });
  await useServer.getState().login(URL, 'a@b.co', 'pw-12345');
  const seen: Record<string, boolean> = {};
  function Probe() {
    for (const role of ['patient', 'doctor', 'physiotherapist'] as const) seen[role] = useRoleApi(role) !== null;
    return null;
  }
  await act(async () => { create(<Probe />); });
  expect(seen).toEqual({ patient: false, doctor: false, physiotherapist: true });
});
