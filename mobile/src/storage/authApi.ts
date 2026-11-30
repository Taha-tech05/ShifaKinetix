import type { TKey } from '../i18n';
import { checkBaseUrl } from './apiClient';
import { ROLES } from './roles';
import type { Role } from './roles';

/**
 * Email and password accounts on the real `/auth/*` routes. Demo only, not for real patients.
 *
 * The app never sends a role: the SERVER decides it (a patient by default; an invite code, checked by the server, gives a doctor or a
 * physiotherapist). What the server answers here is only a token to try; the identity the app trusts is what `/auth/me` says
 * (see `useServer`). A token and a password are never logged, stored or put in an error message.
 */

/** A refusal from the account routes, with the server's own code so a screen can say what went wrong. */
export class AuthError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null) { super(message); this.name = 'AuthError'; }
}

/** Plain words for each code the account routes use. Anything else is a generic failure (the server's own text is never shown). */
const MESSAGES: Record<string, string> = {
  BAD_CREDENTIALS: 'The email or the password is wrong.',
  ACCOUNT_LOCKED: 'Too many wrong passwords. Wait a few minutes and try again.',
  EMAIL_TAKEN: 'An account with this email already exists. Sign in instead.',
  EMAIL_INVALID: 'Enter a valid email address.',
  PASSWORD_INVALID: 'Choose a password of 8 to 128 characters that is not your email address.',
  INVITE_CODE_INVALID: 'That invite code is not valid.',
};

/** A sentence key the login and register screens translate (the English `message` stays for developer screens and tests). */
export interface AuthErrorKey { key: TKey; status?: number }

const KEYS: Record<string, TKey> = {
  BAD_CREDENTIALS: 'authErrors.badCredentials',
  ACCOUNT_LOCKED: 'authErrors.accountLocked',
  EMAIL_TAKEN: 'authErrors.emailTaken',
  EMAIL_INVALID: 'authErrors.emailInvalid',
  PASSWORD_INVALID: 'authErrors.passwordInvalid',
  INVITE_CODE_INVALID: 'authErrors.inviteInvalid',
  RESPONSE_INVALID: 'authErrors.badResponse',
  NO_SERVER: 'authErrors.noServer',
  ADDRESS_INVALID: 'authErrors.badAddress',
};

/** Which translated sentence fits this failure. Only the code, status and kind of error are read, never the server's text. */
export function authErrorKey(e: unknown): AuthErrorKey {
  if (e instanceof AuthError) {
    if (e.code && KEYS[e.code]) return { key: KEYS[e.code] };
    return e.status ? { key: 'authErrors.failed', status: e.status } : { key: 'authErrors.generic' };
  }
  if (e instanceof TypeError || (e as { name?: unknown } | null)?.name === 'AbortError') return { key: 'authErrors.unreachable' };
  return { key: 'authErrors.generic' };
}

async function codeOf(response: Response): Promise<string | null> {
  try {
    const detail = ((await response.json()) as { detail?: { code?: unknown } } | null)?.detail;
    return typeof detail?.code === 'string' ? detail.code : null;
  } catch { return null; }
}

export interface Account { token: string; identity: { id: string; role: Role } }

async function post(baseUrl: string, path: string, body: Record<string, string>, request: typeof fetch, allowLocalHttp: boolean,
  timeoutMs: number): Promise<Account> {
  const base = checkBaseUrl(baseUrl, allowLocalHttp);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await request(`${base}${path}`, { method: 'POST', redirect: 'error', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) {
      const code = await codeOf(response);
      throw new AuthError(code && MESSAGES[code] ? MESSAGES[code] : `Sign-in failed (${response.status}). Try again later.`, response.status, code);
    }
    const v = await response.json() as { token?: unknown; user?: { id?: unknown; role?: unknown } } | null;
    if (!v || typeof v.token !== 'string' || !v.token.trim() || /[\r\n]/.test(v.token) || !v.user || typeof v.user.id !== 'string'
      || !v.user.id || !ROLES.includes(v.user.role as Role)) throw new AuthError('The server sign-in response was not valid.', response.status, 'RESPONSE_INVALID');
    return { token: v.token, identity: { id: v.user.id, role: v.user.role as Role } };
  } finally { clearTimeout(timer); }
}

const emailOk = (email: string) => /^[^\s@]+@[^\s@]+$/.test(email.trim());

export interface RegisterInput { email: string; password: string; displayName?: string; inviteCode?: string }

/** Sign up. No invite code: a patient. With one, the server alone decides the role; the request carries no role. */
export async function registerAccount(baseUrl: string, input: RegisterInput, request: typeof fetch = fetch, allowLocalHttp = false,
  timeoutMs = 15000): Promise<Account> {
  if (!emailOk(input.email)) throw new AuthError(MESSAGES.EMAIL_INVALID, 0, 'EMAIL_INVALID');
  if (!input.password) throw new AuthError(MESSAGES.PASSWORD_INVALID, 0, 'PASSWORD_INVALID');
  const body: Record<string, string> = { email: input.email.trim(), password: input.password };
  if (input.displayName?.trim()) body.displayName = input.displayName.trim();
  if (input.inviteCode?.trim()) body.inviteCode = input.inviteCode.trim();
  return post(baseUrl, '/auth/register', body, request, allowLocalHttp, timeoutMs);
}

/** Sign in with email and password (any role). */
export async function loginAccount(baseUrl: string, email: string, password: string, request: typeof fetch = fetch, allowLocalHttp = false,
  timeoutMs = 15000): Promise<Account> {
  if (!emailOk(email)) throw new AuthError(MESSAGES.EMAIL_INVALID, 0, 'EMAIL_INVALID');
  if (!password) throw new AuthError(MESSAGES.BAD_CREDENTIALS, 0, 'BAD_CREDENTIALS');
  return post(baseUrl, '/auth/login', { email: email.trim(), password }, request, allowLocalHttp, timeoutMs);
}
