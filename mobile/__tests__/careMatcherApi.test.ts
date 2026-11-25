import { confirm, match, parseMatch } from '../src/care/matcherApi';
import { ApiClient } from '../src/storage/apiClient';
import { CONFIRM_RESPONSE, MATCH_REQUEST, MATCH_RESPONSE, json } from './fixtures/careExamples';

function client(fn: jest.Mock) { return new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200); }

describe('matcher client', () => {
  test('match sends the documented request and only returns a proposal', async () => {
    const f = jest.fn(async () => json(MATCH_RESPONSE));
    const p = await match(client(f), MATCH_REQUEST as never);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://demo.example/answers/match');
    expect(JSON.parse(init.body as string)).toEqual(MATCH_REQUEST);
    expect(f).toHaveBeenCalledTimes(1); // no confirm is ever sent by match()
    expect(p.optionId).toBe('no');
    expect(p.needsConfirm).toBe(true); // even when the server says needs_confirm=false, the phone asks
    expect(p).not.toHaveProperty('answer');
    expect(p).not.toHaveProperty('state');
  });
  test('confirm is the only call that creates an answer; request shape', async () => {
    const f = jest.fn(async () => json(CONFIRM_RESPONSE));
    const c = await confirm(client(f), 1, { confirmed: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://demo.example/answers/match/1/confirm');
    expect(JSON.parse(init.body as string)).toEqual({ confirmed: true });
    expect(c.gate.verdict).toBe('SAFE');
    await confirm(client(f), 1, { confirmed: true, final_option_id: 'yes' });
    expect(JSON.parse((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string)).toEqual({ confirmed: true, final_option_id: 'yes' });
  });
  test('rejects malformed or ranking-carrying responses', () => {
    expect(() => parseMatch({ ...MATCH_RESPONSE, differential: [] })).toThrow();
    expect(() => parseMatch({ ...MATCH_RESPONSE, extra: 1 })).toThrow();
    expect(() => parseMatch({ ...MATCH_RESPONSE, result: 'maybe' })).toThrow();
    expect(() => parseMatch({ ...MATCH_RESPONSE, match_id: '1' })).toThrow();
    expect(() => parseMatch({ ...MATCH_RESPONSE, result: 'unknown' })).toThrow(); // unknown must carry no option
    expect(() => parseMatch(null)).toThrow();
  });
  test('errors are plain words and keep the text out', async () => {
    const f = jest.fn(async () => json({ detail: { code: 'REGION_NOT_ENABLED' } }, 409));
    const err = await match(client(f), { ...MATCH_REQUEST, text: 'private words' } as never).catch((e) => e);
    expect(err.kind).toBe('region');
    expect(err.message).not.toContain('private');
    await expect(confirm(client(f), 0, { confirmed: true })).rejects.toThrow();
  });
});
