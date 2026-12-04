import { router } from 'expo-router';
import { changeEntry, confirmEntry, noneEntry, submitWriteIn, supersedeExcept, useWriteIn } from '../src/chat/live/writeInFlow';
import type { WriteInDeps, WriteInHost } from '../src/chat/live/writeInFlow';
import { dangerLive } from '../src/chat/liveAdapters';
import type { ChatQuestion } from '../src/chat/types';
import { dangerQuestions } from '../src/flow/dangerQuestions';
import { questions } from '../src/gate/evaluate';
import { ApiClient } from '../src/storage/apiClient';
import { CONFIRM_RESPONSE, MATCH_RESPONSE, json } from './fixtures/careExamples';

// Draft, awaiting clinician review. The write-in flow: a match is a proposal; only the patient's confirm, after the server accepted it, records an answer.
const SECRET = 'my arm went numb after the fall zebra-quartz-77';
const on = { composer: true, redFlag: true };
const off = { composer: false, redFlag: false };
const yesNo = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }];
const basicsQ = { id: 'Q_X', type: 'basics', text: 't', options: yesNo, allow_free_text: true, allow_skip: false, needs_body: false } as unknown as ChatQuestion;
const redQ = { ...basicsQ, id: 'chest', type: 'red_flag' } as ChatQuestion;

let calls: { url: string; body: string }[];
let reply: (url: string) => Response | Promise<Response>;
const client = () => new ApiClient('https://demo.example', 'tok', (async (url: string, init?: RequestInit) => {
  calls.push({ url, body: String(init?.body ?? '') });
  return reply(url);
}) as unknown as typeof fetch, false, 200);
const deps = (over: Partial<WriteInDeps> = {}): WriteInDeps => ({ api: client(), intakeId: 'intake-1', lang: 'en', flags: on, ...over });
let log: string[];
const host = (q: ChatQuestion, over: Partial<WriteInHost> = {}): WriteInHost => ({
  question: q, regionId: 'shoulder_right',
  recordConfirmed: (o) => log.push(`confirmed:${o}`), recordUnknown: () => log.push('unknown'), ...over,
});
const urls = () => calls.map((c) => c.url);
const entry = () => useWriteIn.getState().entries[0];
const send = (h: WriteInHost, d: WriteInDeps = deps()) => submitWriteIn(h, SECRET, () => log.push('legacy'), d);

beforeEach(() => {
  calls = []; log = []; useWriteIn.getState().reset();
  reply = (url) => json(url.endsWith('/confirm') ? CONFIRM_RESPONSE : MATCH_RESPONSE);
});

describe('a match is a proposal, never an answer', () => {
  it('nothing is recorded until the patient confirms and the server accepts; then the chip answer is recorded', async () => {
    await send(host(basicsQ));
    expect(entry().status).toBe('pending');
    expect(entry().match).toMatchObject({ optionId: 'no', needsConfirm: true });
    expect(log).toEqual([]);
    expect(urls()).toEqual(['https://demo.example/answers/match']);
    await confirmEntry(entry().id, 'no');
    expect(urls()).toEqual(['https://demo.example/answers/match', 'https://demo.example/answers/match/1/confirm']);
    expect(log).toEqual(['confirmed:no']);
    expect(entry().status).toBe('done');
  });

  it('the answer is recorded after the confirm call finishes, not before', async () => {
    let release!: () => void;
    await send(host(basicsQ));
    reply = (url) => (url.endsWith('/confirm') ? new Promise<Response>((r) => { release = () => r(json(CONFIRM_RESPONSE)); }) : json(MATCH_RESPONSE));
    const pending = confirmEntry(entry().id, 'no');
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toEqual([]);
    release();
    await pending;
    expect(log).toEqual(['confirmed:no']);
  });

  it('a server error on confirm records nothing, never the proposed option: the question stays open', async () => {
    await send(host(basicsQ));
    reply = () => json({ detail: 'x' }, 500);
    await confirmEntry(entry().id, 'no');
    expect(log).toEqual([]);
    expect(entry().notice).toBe('care.matchNotConfirmed');
  });

  it('"None of these" tells the server and records unknown', async () => {
    await send(host(basicsQ));
    await noneEntry(entry().id);
    expect(JSON.parse(calls[1].body)).toEqual({ confirmed: false });
    expect(log).toEqual(['unknown']);
    expect(entry().notice).toBe('care.matchDeclined');
  });

  it('"Change" goes back to the buttons: nothing is recorded, nothing is answered', async () => {
    await send(host(basicsQ));
    changeEntry(entry().id);
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toEqual([]);
    expect(entry().notice).toBe('care.matchChanged');
  });

  it('no match (result unknown) records unknown at once and says so', async () => {
    reply = () => json({ ...MATCH_RESPONSE, option_id: null, result: 'unknown' });
    await send(host(basicsQ));
    expect(log).toEqual(['unknown']);
    expect(entry().notice).toBe('care.matchNone');
  });

  it('a proposed option the question does not have is never offered', async () => {
    reply = () => json({ ...MATCH_RESPONSE, option_id: 'maybe' });
    await send(host(basicsQ));
    expect(log).toEqual(['unknown']);
  });

  it('server error on match records nothing: the question stays open', async () => {
    reply = () => json({ detail: 'x' }, 500);
    await send(host(basicsQ));
    expect(log).toEqual([]);
    expect(entry().notice).toBe('care.matchFailed');
  });

  it('not connected, or the intake is not on the server yet: nothing is sent or recorded, the patient is told', async () => {
    await send(host(basicsQ), deps({ api: null }));
    await send(host(basicsQ), deps({ intakeId: null }));
    expect(calls).toEqual([]);
    expect(log).toEqual([]);
    expect(useWriteIn.getState().entries.map((e) => e.notice)).toEqual(['care.matchOffline', 'care.matchNoRecord']);
  });

  it('an answer given by another means while the proposal waits is not overwritten by the confirm', async () => {
    let open = true;
    await send(host(basicsQ, { stillOpen: () => open }));
    open = false;
    await confirmEntry(entry().id, 'no');
    expect(log).toEqual([]);
  });

  it('a proposal for a question that is no longer on screen is dropped without recording', async () => {
    await send(host(basicsQ));
    supersedeExcept('Q_OTHER');
    expect(entry().status).toBe('done');
    expect(log).toEqual([]);
    await confirmEntry(entry().id, 'no');
    expect(log).toEqual([]);
  });

  it('questions with several answers or movements are never sent: nothing recorded and a plain sentence', async () => {
    await send(host({ ...basicsQ, input: 'multi' } as ChatQuestion));
    await send(host({ ...basicsQ, type: 'movement' } as ChatQuestion));
    expect(calls).toEqual([]);
    expect(log).toEqual([]);
    expect(useWriteIn.getState().entries.map((e) => e.notice)).toEqual(['care.matchNotForThis', 'care.matchNotForThis']);
  });
});

describe('red-flag questions', () => {
  it('without the red-flag flag the old behaviour runs and nothing is sent', async () => {
    await send(host(redQ), deps({ flags: { composer: true, redFlag: false } }));
    expect(log).toEqual(['legacy']);
    expect(calls).toEqual([]);
  });

  it('an unsupported app language sends no safety text and does not take the legacy answer path', async () => {
    await send(host(redQ), deps({ lang: 'ur' }));
    expect(log).toEqual([]);
    expect(calls).toEqual([]);
    expect(useWriteIn.getState().entries).toEqual([]);
  });

  it('with the dev flag a match is still a proposal: never auto-answered, answered only by the tap', async () => {
    reply = (url) => json(url.endsWith('/confirm') ? { ...CONFIRM_RESPONSE, option_id: 'yes' } : { ...MATCH_RESPONSE, option_id: 'yes' });
    await send(host(redQ));
    expect(log).toEqual([]);
    expect(entry().status).toBe('pending');
    await confirmEntry(entry().id, 'yes');
    expect(log).toEqual(['confirmed:yes']);
  });

  it('a danger hit shows only the escalation prompt and answers nothing', async () => {
    reply = () => json({ ...MATCH_RESPONSE, option_id: 'yes', red_flag_hit: true, escalated: true });
    await send(host(redQ));
    expect(entry().status).toBe('escalation');
    expect(log).toEqual([]);
  });

  it('keeps Not sure and has no Skip', () => {
    const lq = dangerLive(dangerQuestions()[0]);
    expect(lq.chat.allow_skip).toBe(false);
    expect(lq.chat.allow_not_sure).not.toBe(false);
  });

  it('opened fixed questions are asked next as normal questions and are not answered', async () => {
    const other = questions.find((q) => q.questionId !== 'chest')!.questionId;
    const push = jest.spyOn(router, 'push');
    reply = () => json({ ...MATCH_RESPONSE, option_id: 'yes', red_flag_hit: true, opened_question_ids: [other] });
    await send(host(redQ));
    expect(push).toHaveBeenCalledWith({ pathname: '/report/danger', params: { review: other } });
    expect(log).toEqual([]);
    push.mockRestore();
  });

  it('opened ids the phone has no question for are not asked and nothing is answered', async () => {
    const push = jest.spyOn(router, 'push');
    reply = () => json({ ...MATCH_RESPONSE, opened_question_ids: ['Q_NOT_A_QUESTION'] });
    // words with no danger phrase: the usual sample holds one, which the phone's own check would rightly open
    await submitWriteIn(host(basicsQ), 'it is a bit sore today', () => log.push('legacy'), deps());
    await noneEntry(entry().id);
    expect(push).not.toHaveBeenCalled();
    push.mockRestore();
  });
});

describe('flags off', () => {
  it('runs the old behaviour and makes no network call and no entry', async () => {
    await send(host(basicsQ), deps({ flags: off }));
    await send(host(redQ), deps({ flags: off }));
    expect(log).toEqual(['legacy', 'legacy']);
    expect(calls).toEqual([]);
    expect(useWriteIn.getState().entries).toEqual([]);
  });
});

describe('what the patient typed', () => {
  it('goes only to POST /answers/match and is never logged', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    await send(host(basicsQ));
    await confirmEntry(entry().id, 'no');
    await send(host(basicsQ));
    await noneEntry(2);
    for (const c of calls) {
      if (c.url.endsWith('/answers/match')) expect(JSON.parse(c.body)).toMatchObject({ text: SECRET, question_id: 'Q_X' });
      else expect(c.body).not.toContain('zebra');
    }
    for (const s of spies) { expect(JSON.stringify(s.mock.calls)).not.toContain('zebra'); s.mockRestore(); }
  });
});

describe('the server says it could not read the words (could_not_run, DEC-7)', () => {
  const notRead = { ...MATCH_RESPONSE, option_id: null, result: 'unknown', could_not_run: true };

  it('the phone asks to be told', async () => {
    await send(host(basicsQ));
    expect(JSON.parse(calls[0].body).report_unavailable).toBe(true);
  });

  it('nothing is saved, not even "unknown", and the patient is told the words were not checked', async () => {
    reply = () => json(notRead);
    await send(host(basicsQ));
    expect(log).toEqual([]);
    expect(entry()).toMatchObject({ status: 'done', notice: 'care.matchFailed' });
    expect(urls()).toEqual(['https://demo.example/answers/match']); // no confirm and no rejection is sent
  });

  it('an option sent along with it is never offered', async () => {
    reply = () => json({ ...MATCH_RESPONSE, could_not_run: true });
    await send(host(basicsQ));
    expect(log).toEqual([]);
    expect(entry().status).toBe('done');
  });

  it('false keeps the old outcome: the matcher ran and nothing matched, so "unknown" is saved', async () => {
    reply = () => json({ ...notRead, could_not_run: false });
    await send(host(basicsQ));
    expect(log).toEqual(['unknown']);
    expect(entry().notice).toBe('care.matchNone');
  });

  it('a danger hit is still handled first', async () => {
    reply = () => json({ ...notRead, red_flag_hit: true });
    await send(host(basicsQ));
    expect(entry().status).toBe('escalation');
    expect(log).toEqual([]);
  });

  it('a value that is not true or false is refused, and nothing is saved', async () => {
    reply = () => json({ ...notRead, could_not_run: 'yes' });
    await send(host(basicsQ));
    expect(log).toEqual([]);
    expect(entry().notice).toBe('care.matchFailed');
  });
});
