// Sending a safe or unclear assessment to a doctor, and the doctor's one reply (SD-3). "Sent" is never "seen", a red flag is
// never "sent", and a reply written while a case was safe is never shown after a danger sign. Fictional data only.
import './support/mockBody3d';
import { act, create } from 'react-test-renderer';
import { MyCareThread } from '../src/care/MyCareThread';
import { parseSendResult, parseSendState } from '../src/care/caseSendApi';
import { SendCase } from '../src/care/SendCase';
import { parseSentPage, replyProblem } from '../src/doctor/sentApi';
import { SentCases } from '../src/doctor/SentCases';
import { setLanguage, t } from '../src/i18n';
import { clearServerStops, useServerStops } from '../src/server/serverStop';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
let calls: { method: string; path: string; body: string }[];
let reply: (method: string, path: string) => Response;
const api = new ApiClient('https://demo.example', 'tok', (async (url: string, init?: RequestInit) => {
  const call = { method: String(init?.method), path: url.replace('https://demo.example', ''), body: String(init?.body ?? '') };
  calls.push(call);
  return reply(call.method, call.path);
}) as unknown as typeof fetch, false, 200);
const state = (s: string) => ({ intakeId: 'i1', state: s, sentAt: s === 'not_sent' ? null : '2026-12-01T10:00:00+00:00', repliedAt: null });
const result = (s: string, verdict = 'SAFE') => ({ ...state(s), gate: { verdict, level: verdict === 'RED_FLAG' ? 'URGENT' : 'ROUTINE' }, message: null });
const tick = () => new Promise((r) => setTimeout(r, 0));
const render = async (el: React.ReactElement) => { await act(async () => { tree = create(el); }); await act(async () => { await tick(); }); };
const dump = () => JSON.stringify(tree.toJSON());
const pressables = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const press = async (label: string) => { await act(async () => { pressables(label)[0].props.onPress(); await tick(); }); };

beforeEach(() => { setLanguage('en'); calls = []; clearServerStops(); });
afterEach(() => act(() => tree?.unmount()));

describe('the server answers are checked strictly', () => {
  it('accepts the documented shapes only', () => {
    expect(parseSendState(state('sent'), 'i1').state).toBe('sent');
    expect(parseSendResult(result('sent'), 'i1').gate.verdict).toBe('SAFE');
    // the levels the real server sends: SAFE is SOON or ROUTINE, CLARIFY has none
    for (const [verdict, level] of [['SAFE', 'SOON'], ['SAFE', 'ROUTINE'], ['CLARIFY', null]]) {
      expect(parseSendResult({ ...result('sent'), gate: { verdict, level } }, 'i1').gate.level).toBe(level);
    }
    expect(() => parseSendResult({ ...result('sent'), gate: { verdict: 'SAFE', level: 'LOW' } }, 'i1')).toThrow();
    for (const bad of [{ ...state('sent'), state: 'seen' }, { ...state('sent'), intakeId: 'other' }, { ...state('sent'), differential: [] }, null]) {
      expect(() => parseSendState(bad, 'i1')).toThrow();
    }
    expect(() => parseSendResult(result('sent', 'RED_FLAG'), 'i1')).toThrow(); // a red flag is never "sent"
    expect(() => parseSendResult({ ...result('sent'), extra: 1 }, 'i1')).toThrow();
    expect(() => parseSentPage({ cases: [{ ...state('sent') }], total: 1 })).toThrow();
  });
});

describe('the patient', () => {
  it('nothing says sent until the server says so; the words never say a doctor has seen it', async () => {
    reply = (m) => json(m === 'POST' ? result('sent') : state('not_sent'));
    const onSent = jest.fn();
    await render(<SendCase api={api} intakeId="i1" onSent={onSent} />);
    expect(dump()).not.toContain(t('connectDoctor.sent'));
    expect(onSent).not.toHaveBeenCalled();
    await press(t('connectDoctor.send'));
    expect(calls[1]).toEqual({ method: 'POST', path: '/intakes/i1/send', body: '' }); // no typed words are sent
    expect(dump()).toContain(t('connectDoctor.sent'));
    expect(dump()).not.toMatch(/has seen|has read/);
    expect(onSent).toHaveBeenCalled();
    expect(pressables(t('connectDoctor.send'))).toHaveLength(0);
  });

  it('a failure sends nothing: it says why and can be tried again', async () => {
    reply = () => json({ detail: 'x' }, 404);
    await render(<SendCase api={api} intakeId="i1" />);
    await press(t('connectDoctor.send'));
    expect(dump()).not.toContain(t('connectDoctor.sent'));
    expect(dump()).toContain(t('care.errNetwork'));
    expect(pressables(t('connectDoctor.send'))).toHaveLength(1);
  });

  it('a red flag from the server is not "sent": the stop is recorded and the urgent words are shown', async () => {
    reply = (m) => json(m === 'POST' ? result('escalated', 'RED_FLAG') : state('not_sent'));
    const onSent = jest.fn();
    await render(<SendCase api={api} intakeId="i1" onSent={onSent} />);
    await press(t('connectDoctor.send'));
    expect(useServerStops.getState().stops.i1).toEqual({ verdict: 'RED_FLAG', level: 'URGENT' });
    expect(dump()).toContain(t('urgent.title'));
    expect(dump()).not.toContain(t('connectDoctor.sent'));
    expect(onSent).not.toHaveBeenCalled();
  });

  it('sending never clears an earlier stop', async () => {
    useServerStops.setState({ stops: { i1: { verdict: 'RED_FLAG', level: 'URGENT' } } });
    reply = (m) => json(m === 'POST' ? result('sent') : state('not_sent'));
    await render(<SendCase api={api} intakeId="i1" />);
    await press(t('connectDoctor.send'));
    expect(useServerStops.getState().stops.i1).toBeDefined();
  });

  it('with no confirmed assessment there is nothing to send and nothing is requested', async () => {
    await render(<SendCase api={api} intakeId={null} />);
    expect(tree.toJSON()).toBeNull();
    expect(calls).toEqual([]);
  });

  const page = (status: string, messages: unknown[]) => ({ intakeId: 'i1', status, messages, lastId: 3, moreAvailable: false,
    doctorReplied: true, lastDoctorMessageId: 1, lastDoctorMessageAt: '2026-12-01T10:00:00+00:00' });
  const message = (id: number, text: string, meta: Record<string, unknown>) => ({ id, role: 'doctor', kind: 'reply', text, at: '2026-12-01T10:00:00+00:00', meta });

  it('a reply to a sent case is shown while the thread is open', async () => {
    reply = () => json(page('open', [message(1, 'earlier-words', { sentCase: true })]));
    await render(<MyCareThread api={api} intakeId="i1" focused />);
    expect(dump()).toContain('earlier-words');
    expect(dump()).toContain(t('care.threadDoctorReplied'));
  });

  it('after a danger sign that earlier reply is not shown and no reply is claimed', async () => {
    reply = () => json(page('escalated', [message(1, 'earlier-words', { sentCase: true })]));
    await render(<MyCareThread api={api} intakeId="i1" focused />);
    expect(dump()).not.toContain('earlier-words');
    expect(dump()).not.toContain(t('care.threadDoctorReplied'));
  });

  it('a case stopped again after a reply warns that the earlier reply does not answer the new sign', async () => {
    reply = () => json(page('escalated', [message(1, 'earlier-answer', { draftVersion: 1 })]));
    await render(<MyCareThread api={api} intakeId="i1" focused />);
    expect(dump()).toContain('earlier-answer'); // the history stays
    expect(dump()).toContain(t('urgent.title'));
    expect(dump()).toContain(t('care.threadEarlierReply'));
    expect(dump().indexOf(t('care.threadEarlierReply'))).toBeLessThan(dump().indexOf('earlier-answer'));
    expect(dump()).not.toContain(t('care.threadDoctorReplied'));
  });

  it.each([
    ['escalated with no reply to show', 'escalated', [message(1, 'earlier-words', { sentCase: true })]],
    ['answered after the danger sign', 'doctor_replied', [message(2, 'urgent-answer', { draftVersion: 2 })]],
    ['open', 'open', [message(1, 'earlier-words', { sentCase: true })]],
  ])('no earlier-reply warning when %s', async (_name, status, rows) => {
    reply = () => json(page(status, rows));
    await render(<MyCareThread api={api} intakeId="i1" focused />);
    expect(dump()).not.toContain(t('care.threadEarlierReply'));
  });

  it('after the red flag is answered only the approved answer is shown', async () => {
    reply = () => json(page('doctor_replied', [message(1, 'earlier-words', { sentCase: true }), message(2, 'urgent-answer', { draftVersion: 2 })]));
    await render(<MyCareThread api={api} intakeId="i1" focused />);
    expect(dump()).not.toContain('earlier-words');
    expect(dump()).toContain('urgent-answer');
  });
});

describe('the doctor', () => {
  const row = (s: string) => ({ ...state(s), patientId: 'p1', patientName: 'Test Patient', region: 'shoulder', lastGateVerdict: 'SAFE' });
  const type = async (words: string) => {
    await act(async () => { tree.root.findAll((n) => (n.type as unknown) === 'TextInput')[0].props.onChangeText(words); });
  };

  it('sees a sent case and sends one reply; the last audit verdict is not shown as the result', async () => {
    let current = 'sent';
    reply = (m) => {
      if (m !== 'POST') return json({ cases: [row(current)], total: 1 });
      current = 'replied';
      return json(state('replied'));
    };
    await render(<SentCases api={api} />);
    expect(dump()).toContain('Test Patient');
    expect(dump()).not.toContain('SAFE');
    await type('  Please rest.  ');
    await press(t('sentCases.reply'));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.path).toBe('/doctor/sent/i1/reply');
    expect(JSON.parse(post.body)).toEqual({ replyText: 'Please rest.' });
    expect(dump()).toContain(t('sentCases.stateReplied'));
    expect(pressables(t('sentCases.reply'))).toHaveLength(0);
  });

  it('an escalated case takes no reply here', async () => {
    reply = () => json({ cases: [row('escalated')], total: 1 });
    await render(<SentCases api={api} />);
    expect(pressables(t('sentCases.reply'))).toHaveLength(0);
    expect(pressables(t('sentCases.openThread'))).toHaveLength(1);
  });

  it.each([['REPLY_BLOCKED', 'sentCases.blocked'], ['ALREADY_REPLIED', 'sentCases.already'], ['CASE_ESCALATED', 'sentCases.escalatedNow'],
    ['OTHER', 'sentCases.replyFailed']])('a refusal %s is said in the words of the app', async (code, key) => {
    reply = (m) => (m === 'POST' ? json({ detail: { code, message: 'server words' } }, 409) : json({ cases: [row('sent')], total: 1 }));
    await render(<SentCases api={api} />);
    await type('words');
    await press(t('sentCases.reply'));
    expect(dump()).toContain(t(key as never));
    expect(dump()).not.toContain('server words');
  });

  it('an unknown failure is never reported as a reason it did not give', () => {
    expect(replyProblem(new Error('network'))).toBe('sentCases.replyFailed');
  });
});
