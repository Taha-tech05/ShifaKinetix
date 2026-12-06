import { ApiClient } from '../src/storage/apiClient';
import { NoConversationError, parseDetail, parseDraft, parsePage, parseWarnings, threadsApi } from '../src/doctor/threadsApi';
import { detail, draft, summary } from './support/doctorThreadsFixtures';

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
let fetchMock: jest.SpyInstance;
const api = () => new ApiClient('https://demo.example', 'tok', fetch, false, 200);
const last = () => { const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, RequestInit]; return { url, init }; };
beforeEach(() => { fetchMock = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => fetchMock.mockRestore());

describe('request shapes (docs/api-examples.md)', () => {
  test('list: GET with status, limit and offset', async () => {
    fetchMock.mockResolvedValue(json({ threads: [summary(1)], total: 1 }));
    const page = await threadsApi.list(api(), { status: 'escalated', limit: 20, offset: 40 });
    expect(page.total).toBe(1);
    expect(last().url).toBe('https://demo.example/doctor/threads?status=escalated&limit=20&offset=40');
    expect(last().init.method).toBe('GET');
  });
  test('detail: GET one thread', async () => {
    fetchMock.mockResolvedValue(json(detail()));
    await threadsApi.detail(api(), 'intake-1');
    expect(last().url).toBe('https://demo.example/doctor/threads/intake-1');
  });
  test('generate draft: POST', async () => {
    fetchMock.mockResolvedValue(json({ draft: draft(3) }));
    expect((await threadsApi.generateDraft(api(), 'intake-1')).version).toBe(3);
    expect(last().url).toMatch(/\/doctor\/threads\/intake-1\/draft$/);
    expect(last().init.method).toBe('POST');
  });
  test('save edit: PUT with baseVersion and the fields given', async () => {
    fetchMock.mockResolvedValue(json({ draft: draft(3), warnings: ['Mentions a drug'] }));
    const r = await threadsApi.saveEdit(api(), 'intake-1', { baseVersion: 2, replyText: 'Please come today.' });
    expect(last().init.method).toBe('PUT');
    expect(JSON.parse(String(last().init.body))).toEqual({ baseVersion: 2, replyText: 'Please come today.' });
    expect(r.warnings).toEqual(['Mentions a drug']);
  });
  test('approve: POST with exactly the version', async () => {
    fetchMock.mockResolvedValue(json({ draft: draft(4, { status: 'approved' }), threadStatus: 'doctor_replied' }));
    const r = await threadsApi.approve(api(), 'intake-1', 3);
    expect(JSON.parse(String(last().init.body))).toEqual({ version: 3 });
    expect(last().url).toMatch(/\/approve$/);
    expect(r.threadStatus).toBe('doctor_replied');
  });
});

describe('plain-words errors', () => {
  const failWith = (status: number) => fetchMock.mockResolvedValue(json({}, status));
  test('stale baseVersion on edit', async () => {
    failWith(409);
    await expect(threadsApi.saveEdit(api(), 'i', { baseVersion: 1, replyText: 'x' })).rejects.toThrow('Someone else changed this draft; reload');
  });
  test('stale version on approve', async () => {
    failWith(409);
    await expect(threadsApi.approve(api(), 'i', 1)).rejects.toThrow('Someone else changed this draft; reload');
  });
  test('draft on a thread that is not escalated', async () => {
    failWith(409);
    await expect(threadsApi.generateDraft(api(), 'i')).rejects.toThrow('escalated');
  });
  test('404, 422, 401, 403', async () => {
    // reading a case's thread: 404 is "no conversation yet" (a case the patient never chatted on), not a failure
    failWith(404); await expect(threadsApi.detail(api(), 'i')).rejects.toBeInstanceOf(NoConversationError);
    failWith(404); await expect(threadsApi.generateDraft(api(), 'i')).rejects.toThrow('not found');
    failWith(422); await expect(threadsApi.list(api())).rejects.toThrow('did not accept');
    failWith(401); await expect(threadsApi.list(api())).rejects.toThrow('expired');
    failWith(403); await expect(threadsApi.list(api())).rejects.toThrow('not allowed');
  });
  test('a network failure does not leak details', async () => {
    fetchMock.mockRejectedValue(new Error('secret chest pain text'));
    await expect(threadsApi.list(api())).rejects.toThrow('Could not reach the server');
  });
});

describe('strict validation', () => {
  test('accepts the documented shapes', () => {
    expect(parsePage({ threads: [summary(1)], total: 1 }).threads[0].intakeId).toBe('intake-1');
    expect(parseDetail(detail()).latestDraft?.version).toBe(2);
    expect(parseWarnings(undefined)).toEqual([]);
  });
  test.each([
    ['list: bad status', () => parsePage({ threads: [{ ...summary(1), status: 'closed' }], total: 1 })],
    ['list: missing total', () => parsePage({ threads: [] })],
    ['list: messageCount not a number', () => parsePage({ threads: [{ ...summary(1), messageCount: 'x' }], total: 1 })],
    ['list: not an object', () => parsePage([])],
    ['detail: bad role', () => parseDetail({ ...detail(), messages: [{ id: 1, role: 'robot', kind: 'm', text: 't', at: 'a' }] })],
    ['detail: bad draft', () => parseDetail({ ...detail(), latestDraft: { ...draft(1), status: 'weird' } })],
    ['detail: draftHistory missing', () => parseDetail({ ...detail(), draftHistory: undefined })],
    ['draft: version 0', () => parseDraft(draft(0))],
    ['draft: soap plan not strings', () => parseDraft({ ...draft(1), soap: { ...draft(1).soap, plan: [1] } })],
    ['warnings: numbers', () => parseWarnings([1])],
  ])('rejects %s', (_n, fn) => expect(fn).toThrow('not in the expected form'));
  test('a detail for another thread is rejected', async () => {
    fetchMock.mockResolvedValue(json(detail()));
    await expect(threadsApi.detail(api(), 'other')).rejects.toThrow('not in the expected form');
  });
  test('a malformed server answer surfaces as the plain error', async () => {
    fetchMock.mockResolvedValue(json({ threads: 'no', total: 1 }));
    await expect(threadsApi.list(api())).rejects.toThrow('not in the expected form');
  });
});
