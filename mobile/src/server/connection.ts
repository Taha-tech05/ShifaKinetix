import { create } from 'zustand';
import { ApiClient, checkBaseUrl } from '../storage/apiClient';
import type { ApiIdentity } from '../storage/apiClient';
import { AuthError, authErrorKey, loginAccount, registerAccount } from '../storage/authApi';
import type { AuthErrorKey, RegisterInput } from '../storage/authApi';
import { useSettings } from '../store/settings';
import { DEFAULT_API_URL, DEMO_ACCOUNTS } from './defaults';

// Plain http is only accepted for localhost and private network addresses (see checkBaseUrl), and only in development builds or in a
// demo build made with EXPO_PUBLIC_ALLOW_LOCAL_HTTP=1 (the demo APK, which talks to the team's laptop on the same Wi-Fi). Any other
// address must be https.
const DEV = (typeof __DEV__ !== 'undefined' && __DEV__) || process.env.EXPO_PUBLIC_ALLOW_LOCAL_HTTP === '1';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

interface ConnectionState {
  status: ConnectionStatus;
  baseUrl: string;
  api: ApiClient | null;
  /** Who the SERVER says this is (GET /auth/me). Never set from the app's own settings or from what the user picked. */
  identity: ApiIdentity | null;
  error: string;
  /** The same failure as a key the sign-in screens can translate; null when there is none. */
  errorKey: AuthErrorKey | null;
  /** The assessment a doctor is looking at (typed in, as the server has no list endpoint). */
  lookupId: string;
  setLookupId: (id: string) => void;
  /** Intakes uploaded from this phone in this run, newest first (the doctor list can show them). */
  recentIntakeIds: string[];
  rememberIntake: (id: string) => void;
  signInDev: (baseUrl: string, userId: string, role: 'patient' | 'doctor') => Promise<void>;
  /** One tap: sign in to the fixed demo account for that role, at the current address. */
  signInDemo: (role: 'patient' | 'doctor') => Promise<void>;
  /** Sign up (a patient; an invite code lets the SERVER give a doctor or physiotherapist) and enter the app. Never sends a role. */
  register: (baseUrl: string, input: RegisterInput) => Promise<void>;
  /** Sign in with email and password (any role) and enter the app. The role shown is what the server says at /auth/me. */
  login: (baseUrl: string, email: string, password: string) => Promise<void>;
  /** End the server session (best effort), drop the connection and leave the app. Always signs out on this phone. */
  signOut: () => Promise<void>;
  setBaseUrl: (baseUrl: string) => void;
  connectWithToken: (baseUrl: string, token: string) => Promise<void>;
  disconnect: () => void;
}

// Every connection attempt gets a number; an answer that arrives after a newer attempt or a disconnect is dropped.
let generation = 0;

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Could not reach the server. Saved data is retained.');

/** Before an account request: is the address usable, and is a server there? Each failure keeps its message and gets its own code. */
async function reachServer(baseUrl: string): Promise<void> {
  try { checkBaseUrl(baseUrl, DEV); } catch (e) { throw new AuthError(message(e), 0, 'ADDRESS_INVALID'); }
  try { await ApiClient.health(baseUrl, fetch, DEV); } catch (e) {
    if (authErrorKey(e).key === 'authErrors.unreachable') throw e;
    throw new AuthError(message(e), 0, 'NO_SERVER');
  }
}

async function verify(baseUrl: string, token: string): Promise<{ api: ApiClient; identity: ApiIdentity }> {
  const api = new ApiClient(baseUrl, token, fetch, DEV);
  const identity = await api.identity();
  return { api, identity };
}

/** One server connection for the whole app. Kept in memory only: the token is never stored, and a restart signs out. */
export const useServer = create<ConnectionState>((set, get) => {
  const attempt = async (baseUrl: string, work: (current: number) => Promise<{ api: ApiClient; identity: ApiIdentity }>) => {
    const current = ++generation;
    set({ status: 'connecting', error: '', errorKey: null, api: null, identity: null, baseUrl });
    try {
      const { api, identity } = await work(current);
      if (current !== generation) return;
      set({ status: 'connected', api, identity, baseUrl: api.baseUrl, error: '', errorKey: null });
    } catch (e) {
      if (current !== generation) return;
      set({ status: 'disconnected', api: null, identity: null, error: message(e), errorKey: authErrorKey(e) });
    }
  };
  return {
    status: 'disconnected', baseUrl: DEFAULT_API_URL, api: null, identity: null, error: '', errorKey: null, lookupId: '',
    setLookupId: (lookupId) => set({ lookupId }),
    recentIntakeIds: [],
    rememberIntake: (id) => set((st) => ({ recentIntakeIds: [id, ...st.recentIntakeIds.filter((x) => x !== id)].slice(0, 10) })),
    setBaseUrl: (baseUrl) => set({ baseUrl }),
    signInDev: (baseUrl, userId, role) => attempt(baseUrl.trim(), async () => {
      await ApiClient.health(baseUrl.trim(), fetch, DEV);
      const login = await ApiClient.devLogin(baseUrl.trim(), userId, role, fetch, DEV);
      return verify(baseUrl.trim(), login.token);
    }),
    register: (baseUrl, input) => attempt(baseUrl.trim(), async () => {
      await reachServer(baseUrl.trim());
      const account = await registerAccount(baseUrl.trim(), input, fetch, DEV);
      const connected = await verify(baseUrl.trim(), account.token);
      useSettings.getState().signIn();
      return connected;
    }),
    login: (baseUrl, email, password) => attempt(baseUrl.trim(), async () => {
      await reachServer(baseUrl.trim());
      const account = await loginAccount(baseUrl.trim(), email, password, fetch, DEV);
      const connected = await verify(baseUrl.trim(), account.token);
      useSettings.getState().signIn();
      return connected;
    }),
    signOut: async () => {
      const api = get().api;
      get().disconnect();                              // first: nothing can use the token any more, whatever the server says
      useSettings.getState().signOut();
      try { await api?.logout(); } catch { /* the phone is signed out either way; the token expires on the server */ }
    },
    signInDemo: (role) => get().signInDev(get().baseUrl, DEMO_ACCOUNTS[role], role),
    connectWithToken: (baseUrl, token) => attempt(baseUrl.trim(), async () => {
      await ApiClient.health(baseUrl.trim(), fetch, DEV);
      return verify(baseUrl.trim(), token);
    }),
    disconnect: () => {
      generation++;
      set({ status: 'disconnected', api: null, identity: null, error: '', errorKey: null, lookupId: '', recentIntakeIds: [] });
    },
  };
});
