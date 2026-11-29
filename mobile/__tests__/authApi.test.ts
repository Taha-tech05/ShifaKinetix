import { AuthError, authErrorKey, loginAccount, registerAccount } from '../src/storage/authApi';
import { ApiClient } from '../src/storage/apiClient';

// Real account routes, mocked HTTP. Draft, awaiting clinician review. Demo only.
const ok = (role: string) => ({ token: 'tok-1', tokenType: 'Bearer', user: { id: 'u_1', role, displayName: 'A' } });
const reply = (body: unknown, status = 200) => jest.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
const URL = 'https://demo.example';

test('register sends the email and password, and no role, whatever the screen holds', async () => {
  const request = reply(ok('patient'));
  const account = await registerAccount(URL, { email: ' ana@example.org ', password: 'correct horse 42', displayName: ' Ana ',
    role: 'doctor' } as never, request);
  const [url, init] = request.mock.calls[0];
  expect(url).toBe(`${URL}/auth/register`);
  expect(JSON.parse(init.body)).toEqual({ email: 'ana@example.org', password: 'correct horse 42', displayName: 'Ana' });
  expect(init).toMatchObject({ method: 'POST', redirect: 'error' });
  expect(init.headers).not.toHaveProperty('Authorization');
  expect(account.identity).toEqual({ id: 'u_1', role: 'patient' });
});

test('an invite code is sent as the code only (the server picks the role)', async () => {
  const request = reply(ok('doctor'));
  await registerAccount(URL, { email: 'dr@example.org', password: 'doctor password 1', inviteCode: ' CODE-1 ' }, request);
  const body = JSON.parse(request.mock.calls[0][1].body);
  expect(body.inviteCode).toBe('CODE-1');
  expect(body).not.toHaveProperty('role');
});

test('a blank invite code is not sent', async () => {
  const request = reply(ok('patient'));
  await registerAccount(URL, { email: 'a@b.co', password: 'pw-12345', inviteCode: '   ' }, request);
  expect(JSON.parse(request.mock.calls[0][1].body)).not.toHaveProperty('inviteCode');
});

test.each(['patient', 'doctor', 'physiotherapist'])('login returns the %s role the server reports', async (role) => {
  const request = reply(ok(role));
  expect((await loginAccount(URL, 'a@b.co', 'pw-12345', request)).identity.role).toBe(role);
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ email: 'a@b.co', password: 'pw-12345' });
});

test.each([
  [401, 'BAD_CREDENTIALS', 'email or the password is wrong'],
  [429, 'ACCOUNT_LOCKED', 'Too many wrong passwords'],
  [409, 'EMAIL_TAKEN', 'already exists'],
  [403, 'INVITE_CODE_INVALID', 'invite code is not valid'],
  [422, 'PASSWORD_INVALID', '8 to 128'],
  [422, 'EMAIL_INVALID', 'valid email'],
] as const)('%i %s is said in plain words, never with the server text', async (status, code, words) => {
  const error = await loginAccount(URL, 'a@b.co', 'pw-12345', reply({ detail: { code, message: 'server internals' } }, status)).catch((e) => e);
  expect(error).toBeInstanceOf(AuthError);
  expect(error).toMatchObject({ status, code });
  expect(error.message).toContain(words);
  expect(error.message).not.toContain('server internals');
});

test('an unknown failure and a body that is not JSON give a generic message', async () => {
  await expect(loginAccount(URL, 'a@b.co', 'pw-12345', reply({ detail: 'x' }, 500))).rejects.toThrow('failed (500)');
  const request = jest.fn().mockResolvedValue(new Response('<html>', { status: 502 }));
  await expect(loginAccount(URL, 'a@b.co', 'pw-12345', request)).rejects.toThrow('failed (502)');
});

test.each([
  [{}], [{ token: '', user: { id: 'u', role: 'patient' } }], [{ token: 'a\nb', user: { id: 'u', role: 'patient' } }],
  [{ token: 't', user: { id: 'u', role: 'admin' } }], [{ token: 't', user: { id: '', role: 'patient' } }], [null],
])('an invalid sign-in response is refused: %p', async (body) => {
  await expect(loginAccount(URL, 'a@b.co', 'pw-12345', reply(body))).rejects.toThrow('not valid');
});

test('nothing is requested for an empty email or password', async () => {
  const request = reply(ok('patient'));
  await expect(loginAccount(URL, 'not-an-email', 'pw', request)).rejects.toBeInstanceOf(AuthError);
  await expect(loginAccount(URL, 'a@b.co', '', request)).rejects.toBeInstanceOf(AuthError);
  await expect(registerAccount(URL, { email: 'a@b.co', password: '' }, request)).rejects.toBeInstanceOf(AuthError);
  expect(request).not.toHaveBeenCalled();
});

test('the address rules apply: plain http only for a local development server', async () => {
  const request = reply(ok('patient'));
  await expect(loginAccount('http://public.example', 'a@b.co', 'pw-12345', request, true)).rejects.toThrow();
  await expect(loginAccount('http://127.0.0.1:8000', 'a@b.co', 'pw-12345', request, false)).rejects.toThrow();
  await expect(loginAccount('http://127.0.0.1:8000', 'a@b.co', 'pw-12345', request, true)).resolves.toBeDefined();
});

test('the password never appears in an error', async () => {
  const error = await loginAccount(URL, 'a@b.co', 'my-secret-pw', reply({ detail: { code: 'BAD_CREDENTIALS' } }, 401)).catch((e) => e);
  expect(JSON.stringify([error.message, error.code])).not.toContain('my-secret-pw');
});

test('a stalled request is aborted at the deadline', async () => {
  const request = jest.fn((_u, init) => new Promise<Response>((_res, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))));
  await expect(loginAccount(URL, 'a@b.co', 'pw-12345', request as never, false, 5)).rejects.toThrow('aborted');
});

test('logout posts with the bearer token and needs the server to confirm', async () => {
  const request = reply({ status: 'signed_out' });
  await new ApiClient(URL, 'tok-1', request).logout();
  expect(request.mock.calls[0][0]).toBe(`${URL}/auth/logout`);
  expect(request.mock.calls[0][1]).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer tok-1' } });
  await expect(new ApiClient(URL, 'tok-1', reply({ status: 'x' })).logout()).rejects.toThrow('did not confirm');
});

test('identity accepts the physiotherapist role and refuses an unknown one', async () => {
  expect(await new ApiClient(URL, 't', reply({ id: 'u', role: 'physiotherapist' })).identity()).toEqual({ id: 'u', role: 'physiotherapist' });
  await expect(new ApiClient(URL, 't', reply({ id: 'u', role: 'admin' })).identity()).rejects.toThrow('could not be verified');
});

describe('translated sign-in errors', () => {
  it.each([
    ['BAD_CREDENTIALS', 401, 'authErrors.badCredentials'], ['ACCOUNT_LOCKED', 429, 'authErrors.accountLocked'],
    ['EMAIL_TAKEN', 409, 'authErrors.emailTaken'], ['EMAIL_INVALID', 422, 'authErrors.emailInvalid'],
    ['PASSWORD_INVALID', 422, 'authErrors.passwordInvalid'], ['INVITE_CODE_INVALID', 403, 'authErrors.inviteInvalid'],
    ['RESPONSE_INVALID', 200, 'authErrors.badResponse'], ['NO_SERVER', 0, 'authErrors.noServer'], ['ADDRESS_INVALID', 0, 'authErrors.badAddress'],
  ])('%s has its own sentence', (code, status, key) => {
    expect(authErrorKey(new AuthError('x', status, code))).toEqual({ key });
  });

  it('anything else is generic, and the server text is never used', () => {
    expect(authErrorKey(new AuthError('server internals', 500, 'SOMETHING_NEW'))).toEqual({ key: 'authErrors.failed', status: 500 });
    expect(authErrorKey(new TypeError('Network request failed'))).toEqual({ key: 'authErrors.unreachable' });
    expect(authErrorKey(new Error('server internals'))).toEqual({ key: 'authErrors.generic' });
  });
});
