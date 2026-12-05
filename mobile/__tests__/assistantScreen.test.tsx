import { onlyEnabled } from './support/regions';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { AssistantChat } from '../src/care/AssistantChat';
import { REGIONS } from '../src/regions/registry';

// which regions have a phrase list comes from the shared file; a test can stand in a list for another region
const mockListed = new Set(['shoulder']);
jest.mock('../src/description/localDetector', () => ({ canCheckTyped: (r: string | null) => !!r && mockListed.has(r),
  canCheckLang: (r: string | null, lang: string | null) => !!r && mockListed.has(r) && lang === 'en', detect: () => [] }));
import { ApiClient } from '../src/storage/apiClient';
import { useSettings } from '../src/store/settings';
import { CHAT_ESCALATED, CHAT_PAGE, CHAT_REPLY, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const client = (fn: jest.Mock) => new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200);
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function render(f: jest.Mock | null, regionId: string | null = 'shoulder_right', intakeId: string | null = 'demo-1') {
  await act(async () => { tree = create(<AssistantChat api={f ? client(f) : null} intakeId={intakeId} regionId={regionId} />); });
  await flush();
}
async function type(value: string) {
  const input = tree.root.findByProps({ accessibilityLabel: 'Your message' }) as ReactTestInstance;
  await act(async () => { input.props.onChangeText(value); });
}
const textOf = (n: ReactTestInstance): string => n.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const press = async (label: string) => {
  // a pill by its words, or the icon Send button (no words, only its accessibility label)
  const b = tree.root.findAll((n) => typeof n.props.onPress === 'function' && (textOf(n).includes(label) || n.props.accessibilityLabel === label))[0];
  await act(async () => { b.props.onPress(); });
  await flush();
};

const route = (chat: unknown, history: unknown = CHAT_PAGE) => jest.fn(async (url: string, init?: RequestInit) =>
  (init?.method === 'POST' ? json(chat) : json(history)));
const QA_PAGE = { ...CHAT_PAGE, messages: [...CHAT_PAGE.messages, { id: 3, role: 'assistant', kind: 'explanation',
  text: 'Muscles that may be involved: supraspinatus. This is uncertain and is not a diagnosis.',
  meta: { gate: 'SAFE', next: { action: 'qa' } }, at: '2026-01-01T00:00:02Z' }], lastId: 3 };

test('disconnected shows not-connected and makes no calls', async () => {
  const f = jest.fn();
  await render(null);
  expect(dump()).toContain('Not connected to the server. Sign in to use the assistant.');
  expect(f).not.toHaveBeenCalled();
});

test('a region that is not enabled shows not-available and makes no calls', async () => {
  const restore = onlyEnabled('shoulder');
  const f = route(CHAT_REPLY);
  await render(f, 'knee_left');
  expect(dump()).toContain('not available for this area yet');
  expect(f).not.toHaveBeenCalled();
  restore();
});

test('a normal reply for a non-shoulder region once enabled (region-agnostic) shows the AI label', async () => {
  REGIONS.knee.enabled = true;
  mockListed.add('knee');
  try {
    const f = route({ ...CHAT_REPLY, reply: { text: 'Knee question from the server.', kind: 'message' } });
    await render(f, 'knee_left');
    await press('Yes');
    const posts = f.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(dump()).toContain('Knee question from the server.');
    expect(dump()).toContain('AI-generated, not a diagnosis');
  } finally { REGIONS.knee.enabled = false; mockListed.delete('knee'); }
});

test('an area whose typed words cannot be checked says so before anything can be typed, and nothing is requested', async () => {
  REGIONS.knee.enabled = true;
  try {
    const f = route(CHAT_REPLY);
    await render(f, 'knee_left');
    expect(dump()).toContain('Typing is not available for this area yet');
    expect(dump()).toContain('1122');
    expect(dump()).not.toContain('Your message');
    expect(f).not.toHaveBeenCalled();
  } finally { REGIONS.knee.enabled = false; }
});

test('an unsupported app language disables AI chat free text before typing', async () => {
  useSettings.getState().chooseLanguage('ur');
  try {
    const f = route(CHAT_REPLY);
    await render(f);
    expect(dump()).toContain('اس زبان میں لکھنا بند ہے');
    expect(dump()).not.toContain('Your message');
    expect(f).not.toHaveBeenCalled();
  } finally { useSettings.getState().chooseLanguage('en'); }
});

test('server 409 REGION_NOT_ENABLED shows a plain note, hides the composer and does not retry', async () => {
  REGIONS.knee.enabled = true;
  mockListed.add('knee');
  try {
    const f = jest.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST'
      ? json({ detail: { code: 'REGION_NOT_ENABLED' } }, 409) : json(CHAT_PAGE));
    await render(f, 'knee_left');
    await press('Yes');
    expect(dump()).toContain('not available for this area yet');
    expect(dump()).not.toContain('Your message');
    await flush(); await flush();
    expect(f).toHaveBeenCalledTimes(2); // one history read and one answer attempt, with no retry
  } finally { REGIONS.knee.enabled = false; mockListed.delete('knee'); }
});

test('a follow-up question uses the red-flag question block: a bot bubble, wrapping pill chips with Not sure, no second Talk to a doctor', async () => {
  const f = route(CHAT_REPLY);
  await render(f);
  expect(tree.root.findAll((n) => n.props.testID === 'answer-chips')).not.toHaveLength(0);
  expect(dump()).toContain('ShifaKinetix'); // the same bot label as the red-flag and narrowing questions
  expect(dump()).toContain('Not sure');
  expect(dump()).toContain('AI-generated, not a diagnosis');
  expect(dump()).not.toContain('Talk to a doctor'); // the choice under the report already offers it, once
  await press('Not sure');
  const body = JSON.parse(String((f.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'POST')![1] as RequestInit).body));
  expect(JSON.stringify(body)).toContain('unknown'); // Not sure is sent as unknown, never as No
});

test('the AI chat message box has an icon Send button beside it, not a full-width button', async () => {
  await render(route(CHAT_REPLY, QA_PAGE));
  const send = tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Send');
  expect(send).not.toHaveLength(0);
  expect(textOf(send[0])).toBe('');
});

test('an escalated reply shows only the fixed urgent message and no AI text', async () => {
  const g = route(CHAT_ESCALATED, QA_PAGE);
  await render(g);
  await type('it is getting worse');
  await press('Send');
  const out = dump();
  expect(out).toContain('Please see a doctor now');
  expect(out).toContain('Talk to a doctor');
  expect(out).toContain('1122');
  expect(out).not.toContain('Please talk to a doctor about your shoulder'); // the AI/server sentence is not shown
  expect(out).not.toContain('AI-generated');
  expect(out).not.toContain('it is getting worse');
});

test('history that is already escalated shows only the urgent message', async () => {
  const f = route(CHAT_REPLY, { ...CHAT_PAGE, status: 'escalated' });
  await render(f);
  expect(dump()).toContain('Please see a doctor now');
  expect(dump()).not.toContain('Do you have chest pressure');
});

test('a reply carrying a ranking field is rejected and nothing from it is shown', async () => {
  const f = route({ ...CHAT_REPLY, differential: [{ condition: 'Rotator cuff tear' }] }, QA_PAGE);
  await render(f);
  await type('hello');
  await press('Send');
  expect(dump()).not.toContain('Rotator cuff');
  expect(dump()).toContain('not in the expected form');
});
