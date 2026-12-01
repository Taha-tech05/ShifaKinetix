import { confirmWriteIn, proposeWriteIn, rejectWriteIn } from '../src/chat/live/writeInMatch';
import type { ChatQuestion } from '../src/chat/types';
import { REGIONS } from '../src/regions/registry';
import { ApiClient } from '../src/storage/apiClient';
import { CONFIRM_RESPONSE, MATCH_RESPONSE, json } from './fixtures/careExamples';
import { onlyEnabled } from './support/regions';

const client = (fn: jest.Mock) => new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200);
const q = (type: ChatQuestion['type'], free = true) => ({ id: 'fever', type, text: 't', options: [], allow_free_text: free, allow_skip: false, needs_body: false }) as unknown as ChatQuestion;
const on = { composer: true, redFlag: false };

test('flag off: nothing is sent', async () => {
  const f = jest.fn(async () => json(MATCH_RESPONSE));
  expect(await proposeWriteIn(client(f), 'i', 'shoulder_left', q('basics'), 'no', 'en', { composer: false, redFlag: false })).toBeNull();
  expect(f).not.toHaveBeenCalled();
});

test('red-flag question without the red-flag flag: nothing is sent', async () => {
  const f = jest.fn(async () => json(MATCH_RESPONSE));
  expect(await proposeWriteIn(client(f), 'i', 'shoulder_left', q('red_flag'), 'no', 'en', on)).toBeNull();
  expect(f).not.toHaveBeenCalled();
});

test('disabled region or disconnected: nothing is sent', async () => {
  const restore = onlyEnabled('shoulder');
  const f = jest.fn(async () => json(MATCH_RESPONSE));
  expect(await proposeWriteIn(client(f), 'i', 'knee_left', q('basics'), 'no', 'en', on)).toBeNull();
  expect(await proposeWriteIn(null, 'i', 'shoulder_left', q('basics'), 'no', 'en', on)).toBeNull();
  expect(f).not.toHaveBeenCalled();
  restore();
});

test('a match is only a proposal; the answer exists only after confirm succeeds (any enabled region)', async () => {
  REGIONS.knee.enabled = true;
  try {
    const f = jest.fn(async (url: string) => json(url.endsWith('/confirm') ? CONFIRM_RESPONSE : MATCH_RESPONSE));
    const p = await proposeWriteIn(client(f), 'i', 'knee_left', q('basics'), 'no', 'en', on);
    expect(p?.result).toEqual({ optionId: 'no', confidence: 0.9, needsConfirm: true, redFlagHit: false });
    expect(f).toHaveBeenCalledTimes(1);
    expect(urlsOf(f)).toEqual(['https://demo.example/answers/match']);
    const done = await confirmWriteIn(client(f), p!.matchId, 'no', false);
    expect(done.optionId).toBe('no');
    expect(urlsOf(f)[1]).toBe('https://demo.example/answers/match/1/confirm');
    await rejectWriteIn(client(f), 1);
    expect(JSON.parse((f.mock.calls[2] as unknown as [string, RequestInit])[1].body as string)).toEqual({ confirmed: false });
  } finally { REGIONS.knee.enabled = false; }
});
test('the matcher is told the region of the spot, by its registry key', async () => {
  const knee = REGIONS.knee.enabled; // an earlier test leaves it off
  REGIONS.knee.enabled = true;
  for (const [regionId, key] of [['shoulder_left', 'shoulder'], ['knee_right', 'knee'], ['neck', 'neck']]) {
    const f = jest.fn(async () => json(MATCH_RESPONSE));
    await proposeWriteIn(client(f), 'i', regionId, q('basics'), 'no', 'en', on);
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string))
      .toEqual({ intake_id: 'i', question_id: 'fever', text: 'no', lang: 'en', region: key, report_unavailable: true });
  }
  REGIONS.knee.enabled = knee;
});
const urlsOf = (f: jest.Mock) => f.mock.calls.map((c) => (c as unknown as [string])[0]);
