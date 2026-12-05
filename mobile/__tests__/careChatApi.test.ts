import { getChat, parseChatPage, parseChatReply, sendChat, sendChatAnswer, startChat } from '../src/care/chatApi';
import { ApiClient } from '../src/storage/apiClient';
import { CHAT_ESCALATED, CHAT_NOTICE, CHAT_PAGE, CHAT_PAGE_DOCTOR, CHAT_REPLY, CHAT_REQUEST, json } from './fixtures/careExamples';

function client(fn: jest.Mock) { return new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200); }

describe('sendChat', () => {
  test('request shape matches docs/api-examples.md', async () => {
    const f = jest.fn(async () => json(CHAT_REPLY));
    const r = await sendChat(client(f), 'demo-chat-1', CHAT_REQUEST.text, 'en');
    expect(r.aiLabel).toBe('AI-generated, not a diagnosis');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://demo.example/intakes/demo-chat-1/chat');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(CHAT_REQUEST);
  });
  test('accepts the escalation reply', () => { expect(parseChatReply(CHAT_ESCALATED).escalated).toBe(true); });
  test('accepts the later notice on an escalated thread, which has no next step', () => {
    expect(parseChatReply(CHAT_NOTICE)).toEqual(expect.objectContaining({ escalated: true, next: null }));
  });
  test('"no next step" is only null: a missing or malformed next is still refused', () => {
    const without: Record<string, unknown> = { ...CHAT_NOTICE };
    delete without.next;
    expect(() => parseChatReply(without)).toThrow();
    expect(() => parseChatReply({ ...CHAT_NOTICE, next: 'escalate' })).toThrow();
    expect(() => parseChatReply({ ...CHAT_NOTICE, next: {} })).toThrow();
  });
  test('the region of the assessment goes with the message, and is left out when unknown', async () => {
    const f = jest.fn(async () => json(CHAT_REPLY));
    await sendChat(client(f), 'i', 'hello', 'en', 'knee');
    await sendChat(client(f), 'i', 'hello', undefined, undefined);
    const bodies = f.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string));
    expect(bodies).toEqual([{ text: 'hello', lang: 'en', region: 'knee' }, { text: 'hello' }]);
  });
  test('refuses a message in a language whose safety phrases are not ready before sending it', async () => {
    const f = jest.fn(async () => json(CHAT_REPLY));
    await expect(sendChat(client(f), 'i', 'private Urdu words', 'ur', 'shoulder')).rejects.toMatchObject({ kind: 'invalid' });
    expect(f).not.toHaveBeenCalled();
  });
  test('a message to the doctor carries the stable id, and the text is nowhere in it', async () => {
    const f = jest.fn(async () => json(CHAT_REPLY));
    await sendChat(client(f), 'i', 'my private words', 'en', 'knee', { to: 'doctor', clientMessageId: 'msg-abc_1' });
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string))
      .toEqual({ text: 'my private words', lang: 'en', region: 'knee', to: 'doctor', clientMessageId: 'msg-abc_1' });
  });
  test.each([
    ['differential', { differential: [] }], ['score', { score: 0.7 }], ['draft', { draft: 'x' }], ['condition', { condition: 'Rotator cuff' }],
    ['conditionId', { conditionId: 'a' }], ['unknown field', { extra: 1 }],
  ])('rejects a reply carrying %s', (_n, extra) => { expect(() => parseChatReply({ ...CHAT_REPLY, ...extra })).toThrow(); });
  test('rejects nested ranking, wrong label, malformed shapes', () => {
    expect(() => parseChatReply({ ...CHAT_REPLY, next: { ...CHAT_REPLY.next, score: 1 } })).toThrow();
    expect(() => parseChatReply({ ...CHAT_REPLY, aiLabel: 'x' })).toThrow();
    expect(() => parseChatReply({ ...CHAT_REPLY, escalated: 'no' })).toThrow();
    expect(() => parseChatReply({ ...CHAT_REPLY, reply: { text: 1, kind: 'm' } })).toThrow();
    expect(() => parseChatReply({ ...CHAT_REPLY, gate: { verdict: 'MAYBE', level: null } })).toThrow();
    expect(() => parseChatReply(null)).toThrow();
    expect(() => parseChatReply([])).toThrow();
  });
  test.each([
    [409, { detail: { code: 'REGION_NOT_ENABLED' } }, 'region'], [409, { detail: { code: 'X' } }, 'conflict'], [422, { detail: { code: 'X' } }, 'invalid'],
    [401, {}, 'session'], [403, {}, 'forbidden'], [500, {}, 'network'],
  ])('maps status %s to plain words (%s)', async (status, body, kind) => {
    const f = jest.fn(async () => json(body, status));
    const err = await sendChat(client(f), 'i', 'secret words here').catch((e) => e);
    expect(err.kind).toBe(kind);
    expect(err.message).not.toContain('secret words');
  });
  test('a network failure is plain words and does not echo the text', async () => {
    const f = jest.fn(async () => { throw new TypeError('Network request failed secret words'); });
    const err = await sendChat(client(f), 'i', 'secret words').catch((e) => e);
    expect(err.kind).toBe('network');
    expect(err.message).not.toContain('secret');
  });
});

describe('structured chat answers', () => {
  test('sends a selected answer and the initial chat start request', async () => {
    const f = jest.fn(async () => json(CHAT_REPLY));
    const api = client(f);
    const answer = await sendChatAnswer(api, 'demo-chat-1', 'CHAT_SHOULDER_OVERHEAD', 'Yes', 'shoulder');
    expect(answer.next?.options).toEqual(['Yes', 'No']);
    await startChat(api, 'demo-chat-1', 'shoulder');
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string))
      .toEqual({ questionId: 'CHAT_SHOULDER_OVERHEAD', value: 'Yes', region: 'shoulder' });
    expect(JSON.parse((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string))
      .toEqual({ start: true, region: 'shoulder' });
  });

  test("the chat start says where the structure step ended, so the chat asks that type's follow-ups (Taha's decision, 2026-12-05)", async () => {
    const f = jest.fn(async () => json(CHAT_REPLY));
    await startChat(client(f), 'demo-chat-1', 'knee', 'BONE');
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string))
      .toEqual({ start: true, region: 'knee', structureType: 'BONE' });
  });
});

describe('getChat', () => {
  test('whole conversation, then paging with since and limit', async () => {
    const f = jest.fn(async () => json(CHAT_PAGE));
    const page = await getChat(client(f), 'demo-chat-1');
    expect(page.lastId).toBe(2);
    await getChat(client(f), 'demo-chat-1', { since: 2, limit: 50 });
    expect((f.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe('https://demo.example/intakes/demo-chat-1/chat');
    expect((f.mock.calls[1] as unknown as [string, RequestInit])[0]).toBe('https://demo.example/intakes/demo-chat-1/chat?since=2&limit=50');
    expect((f.mock.calls[1] as unknown as [string, RequestInit])[1].method).toBe('GET');
  });
  test('bad paging is refused before any request', async () => {
    const f = jest.fn(async () => json(CHAT_PAGE));
    await expect(getChat(client(f), 'i', { limit: 501 })).rejects.toThrow();
    await expect(getChat(client(f), 'i', { since: -1 })).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });
  test('doctor reply signals are kept', () => {
    const p = parseChatPage(CHAT_PAGE_DOCTOR);
    expect(p.doctorReplied).toBe(true);
    expect(p.lastDoctorMessageId).toBe(3);
  });
  test('the doctor messaging flag is asked for and kept', async () => {
    const f = jest.fn(async () => json({ ...CHAT_PAGE, doctorMessaging: { canSend: true, reason: null } }));
    const page = await getChat(client(f), 'demo-chat-1', { include: 'messaging' });
    expect((f.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe('https://demo.example/intakes/demo-chat-1/chat?include=messaging');
    expect(page.doctorMessaging).toEqual({ canSend: true, reason: null });
  });
  test.each([
    ['wrong type', { canSend: 'yes', reason: null }],
    ['unknown reason', { canSend: false, reason: 'other' }],
    ['extra key', { canSend: false, reason: null, x: 1 }],
  ])('rejects a doctor messaging flag with %s', (_n, flag) => {
    expect(() => parseChatPage({ ...CHAT_PAGE, doctorMessaging: flag })).toThrow();
  });
  test.each([
    ['differential', { differential: [] }], ['score', { score: 1 }], ['drafts', { drafts: [] }], ['unknown field', { x: 1 }],
    ['bad lastId', { lastId: '2' }], ['bad status', { status: 'weird' }], ['missing flag', { moreAvailable: undefined }],
  ])('rejects a page with %s', (_n, extra) => { expect(() => parseChatPage({ ...CHAT_PAGE, ...extra })).toThrow(); });
  test('rejects a message with a ranking field or bad role', () => {
    const bad = (m: object) => ({ ...CHAT_PAGE, messages: [{ ...CHAT_PAGE.messages[0], ...m }] });
    expect(() => parseChatPage(bad({ score: 1 }))).toThrow();
    expect(() => parseChatPage(bad({ role: 'system' }))).toThrow();
    expect(() => parseChatPage(bad({ meta: { differential: [] } }))).toThrow();
  });
});
