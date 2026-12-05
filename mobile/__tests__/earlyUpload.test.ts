// TA-6 (b to d): the server record is created at the start, what is saved is sent in the background, and only the end of the
// safety flow finalizes it. The phone's own gate never waits for any of this, and a failure here changes nothing.
const mockStore = {
  region: jest.fn(), contentVersion: jest.fn(), syncOrdered: jest.fn(), answers: jest.fn(), lastContextKey: jest.fn(),
  isFinished: jest.fn(), pending: jest.fn(), markServerStarted: jest.fn(), serverStarted: jest.fn(),
};
const mockSession = { activeId: 'intake-1' as string | null };
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => mockSession }));
jest.mock('../src/storage/nativeStore', () => ({ openIntakeStore: async () => mockStore }));
jest.mock('../src/server/defaults', () => ({
  ...jest.requireActual('../src/server/defaults'),
  autoUploadEnabled: () => true,
}));

import { beginEarlyUpload, finalizeIfStarted, pumpEarlyUpload, resetEarlyUpload } from '../src/server/earlyUpload';
import { clearServerStops, useServerStops } from '../src/server/serverStop';
import { useServer } from '../src/server/connection';
import type { ApiClient } from '../src/storage/apiClient';

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
let request: jest.SpyInstance;
const urls = () => request.mock.calls.map((c) => String(c[0]));
const stop = () => useServerStops.getState().stops['intake-1'];
const draft = (id: number) => ({ kind: 'answer' as const, intakeId: 'intake-1', idempotencyKey: `intake-1:${id}`, contentVersion: 3,
  answer: { questionId: 'injury', type: 'yesno', value: true, state: 'answered' } });

function server(opts: { gate?: 'SAFE' | 'RED_FLAG' | 'CLARIFY'; role?: 'patient' | 'doctor' } = {}) {
  const { gate = 'SAFE', role = 'patient' } = opts;
  request.mockImplementation(async (url: string, init: { body?: string }) => {
    if (url.endsWith('/health')) return json({ status: 'ok' });
    if (url.endsWith('/auth/dev-login')) return json({ token: 't', user: { id: `demo-${role}`, role } });
    if (url.endsWith('/auth/me')) return json({ id: `demo-${role}`, role });
    if (url.endsWith('/sync/answers')) {
      const e = JSON.parse(init.body as string);
      return json({ status: 'stored', idempotencyKey: e.idempotencyKey, intakeId: e.intakeId, contentVersion: e.contentVersion,
        eventSeq: 1, answerValid: true, gate: { verdict: 'SAFE', firedRules: [] } });
    }
    if (url.endsWith('/gate')) return json({ verdict: gate, firedRules: [] });
    return json({ status: 'stored' });
  });
}

beforeEach(() => {
  request = jest.spyOn(globalThis, 'fetch');
  mockSession.activeId = 'intake-1';
  mockStore.region.mockReset().mockResolvedValue('shoulder');
  mockStore.contentVersion.mockReset().mockResolvedValue(3);
  mockStore.syncOrdered.mockReset();
  mockStore.answers.mockReset().mockResolvedValue([
    { questionId: 'injury', type: 'yesno', value: true, state: 'answered' },
    { questionId: 'numbness', type: 'yesno', value: null, state: 'unknown' },
  ]);
  mockStore.lastContextKey.mockReset().mockResolvedValue('intake-1:9');
  mockStore.isFinished.mockReset().mockResolvedValue(true);
  mockStore.pending.mockReset().mockResolvedValue([draft(1)]);
  mockStore.markServerStarted.mockReset().mockResolvedValue(undefined);
  mockStore.serverStarted.mockReset().mockResolvedValue(true);
  useServer.getState().disconnect();
  useServer.setState({ baseUrl: 'https://demo.example' });
  clearServerStops();
  resetEarlyUpload();
});
afterEach(() => { request.mockRestore(); useServer.getState().disconnect(); });

describe('beginEarlyUpload', () => {
  test('creates the server record with the region and content version, then remembers it started', async () => {
    server();
    expect(await beginEarlyUpload()).toBe(true);
    const start = request.mock.calls.find((c) => String(c[0]).endsWith('/intakes/intake-1/start'))!;
    expect(JSON.parse(start[1].body)).toEqual({ region: 'shoulder', contentVersion: 3 });
    expect(mockStore.markServerStarted).toHaveBeenCalledWith('intake-1');
    expect(useServer.getState().recentIntakeIds).toContain('intake-1');
  });
  test('no open assessment: nothing is created', async () => {
    server(); mockSession.activeId = null;
    expect(await beginEarlyUpload()).toBe(false);
    expect(mockStore.markServerStarted).not.toHaveBeenCalled();
  });
  test('a server failure is silent and the assessment is not remembered as started', async () => {
    request.mockRejectedValue(new Error('Network request failed'));
    expect(await beginEarlyUpload()).toBe(false);
    expect(mockStore.markServerStarted).not.toHaveBeenCalled();
  });
  test('never signs a doctor out for the early upload', async () => {
    server({ role: 'doctor' });
    await useServer.getState().signInDemo('doctor');
    request.mockClear();
    expect(await beginEarlyUpload()).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(useServer.getState().identity?.role).toBe('doctor');
  });
});

describe('pumpEarlyUpload', () => {
  test('sends what is saved only after the server record was started', async () => {
    server(); mockStore.serverStarted.mockResolvedValue(false);
    await pumpEarlyUpload();
    expect(mockStore.syncOrdered).not.toHaveBeenCalled();
  });
  test('sends the saved answers in order and keeps a red flag', async () => {
    server({ gate: 'RED_FLAG' });
    mockStore.syncOrdered.mockImplementation(async (_id: string, _who: string, send: (e: unknown) => Promise<void>) => {
      await send(draft(1));
      return { sent: 1, remaining: 0 };
    });
    await pumpEarlyUpload();
    expect(request.mock.calls.some((c) => String(c[0]).endsWith('/sync/answers'))).toBe(true);
    expect(stop()?.verdict).toBe('RED_FLAG');
  });
  test.each(['SAFE', 'CLARIFY'] as const)('an unfinished %s does not take over the phone', async (gate) => {
    server({ gate });
    mockStore.syncOrdered.mockImplementation(async (_id: string, _who: string, send: (e: unknown) => Promise<void>) => {
      await send(draft(1));
      return { sent: 1, remaining: 0 };
    });
    await pumpEarlyUpload();
    expect(stop()).toBeUndefined();
  });
  test('nothing waits to be sent: no request is made', async () => {
    server(); mockStore.pending.mockResolvedValue([]);
    await pumpEarlyUpload();
    expect(mockStore.syncOrdered).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });
});

describe('finalizeIfStarted', () => {
  const api = (completion: string, done?: string) => ({
    call: jest.fn(async (method: string, path: string) => path.endsWith('/completion') ? { completion } : { completion: done }),
  }) as unknown as ApiClient;

  test('does nothing for an assessment the phone did not start', async () => {
    mockStore.serverStarted.mockResolvedValue(false);
    expect(await finalizeIfStarted(api('in_progress', 'complete'), 'intake-1', mockStore)).toBe(false);
    expect(mockStore.answers).not.toHaveBeenCalled();
  });
  test('a server that already holds it complete needs no finalize', async () => {
    const client = api('complete');
    expect(await finalizeIfStarted(client, 'intake-1', mockStore)).toBe(true);
    expect(client.call).toHaveBeenCalledTimes(1);
  });
  test('finished and nothing pending: the answers and the last snapshot are finalized', async () => {
    mockStore.pending.mockResolvedValue([]);
    const client = api('in_progress', 'complete');
    expect(await finalizeIfStarted(client, 'intake-1', mockStore)).toBe(true);
    const post = (client.call as jest.Mock).mock.calls.find((c) => c[0] === 'POST')!;
    expect(post[1]).toBe('/intakes/intake-1/finalize');
    expect(post[2]).toEqual({
      answers: [
        { questionId: 'injury', value: true, state: 'answered' },
        { questionId: 'numbness', value: null, state: 'unknown' },
      ],
      contextKey: 'intake-1:9',
    });
  });
  test.each([
    ['not finished', { isFinished: false, pending: [draft(1)] }],
    ['answers still waiting', { isFinished: true, pending: [draft(1)] }],
  ])('%s: never finalizes', async (_n, state) => {
    mockStore.isFinished.mockResolvedValue(state.isFinished);
    mockStore.pending.mockResolvedValue(state.pending);
    const client = api('in_progress', 'complete');
    expect(await finalizeIfStarted(client, 'intake-1', mockStore)).toBe(false);
    expect((client.call as jest.Mock).mock.calls.some((c) => c[0] === 'POST')).toBe(false);
  });
  test('the server refusing to complete is not reported as complete', async () => {
    mockStore.pending.mockResolvedValue([]);
    const client = api('in_progress', 'in_progress');
    expect(await finalizeIfStarted(client, 'intake-1', mockStore)).toBe(false);
  });
});
