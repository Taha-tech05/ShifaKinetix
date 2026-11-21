import { enforceChatRules, eventToAnswer, resolveFlags, toChatQuestion } from '../src/chat/adapters';
import { FREE_TEXT_ON_RED_FLAG } from '../src/chat/config';
import { chatFixtures, redFlagBadFlagsFixture } from '../src/chat/fixtures/chatFixtures';
import { TYPING_MAX_MS, TYPING_MIN_MS, duration, typingDelayMs } from '../src/chat/motion';
import type { AnswerEvent } from '../src/chat/types';
import { dangerQuestions } from '../src/flow/dangerQuestions';
import type { Question } from '../src/questions/types';

const yesno: Question = { questionId: 'q_yn', type: 'yesno', text: 'Yes or no?', isKeyDangerQuestion: true };
const ev = (over: Partial<AnswerEvent>): AnswerEvent => ({ questionId: 'q_yn', optionId: null, source: 'chip', rawText: null, ...over });

describe('chat adapters', () => {
  it('the free-text flag for red-flag questions is off by default', () => {
    expect(FREE_TEXT_ON_RED_FLAG).toBe(false);
  });

  it('every real red-flag question becomes red_flag with Skip off and free text off', () => {
    for (const q of dangerQuestions()) {
      const c = toChatQuestion(q, { type: 'red_flag', allowSkip: true, allowFreeText: true, yesNoLabels: { yes: 'Yes', no: 'No' } });
      expect(c.type).toBe('red_flag');
      expect(c.allow_skip).toBe(false);
      expect(c.allow_free_text).toBe(false);
      expect(c.id).toBe(q.questionId);
      expect(c.text).toBe(q.text);
    }
  });

  it('red-flag free text is allowed only when the flag is on (dev screen)', () => {
    expect(resolveFlags({ type: 'red_flag', freeTextOnRedFlag: true }).allow_free_text).toBe(true);
    expect(resolveFlags({ type: 'red_flag', freeTextOnRedFlag: true }).allow_skip).toBe(false);
  });

  it('Skip defaults: off for basics and red_flag, on for narrowing and movement', () => {
    expect(resolveFlags({ type: 'basics' }).allow_skip).toBe(false);
    expect(resolveFlags({ type: 'red_flag' }).allow_skip).toBe(false);
    expect(resolveFlags({ type: 'narrowing' }).allow_skip).toBe(true);
    expect(resolveFlags({ type: 'movement' }).allow_skip).toBe(true);
  });

  it('forces Skip hidden for red_flag even if the fixture says allow_skip true', () => {
    expect(redFlagBadFlagsFixture.allow_skip).toBe(true);
    const fixed = enforceChatRules(redFlagBadFlagsFixture);
    expect(fixed.allow_skip).toBe(false);
    expect(fixed.allow_free_text).toBe(false);
    expect(enforceChatRules(redFlagBadFlagsFixture, true).allow_free_text).toBe(true);
    expect(enforceChatRules(redFlagBadFlagsFixture, true).allow_skip).toBe(false);
  });

  it('adds Yes/No options to a yes/no question that has none', () => {
    const c = toChatQuestion(yesno, { type: 'narrowing', yesNoLabels: { yes: 'Yes', no: 'No' } });
    expect(c.options.map((o) => o.id)).toEqual(['yes', 'no']);
    expect(c.needs_body).toBe(false);
  });

  it('fixtures cover all four types and carry the draft label', () => {
    expect(new Set(chatFixtures.map((f) => f.type))).toEqual(new Set(['basics', 'red_flag', 'narrowing', 'movement']));
    for (const f of chatFixtures) expect(f.label).toMatch(/awaiting clinician review/);
  });
});

describe('chat answers', () => {
  it('Not sure, Skip and unmatched text are unknown with a null value, never false', () => {
    for (const source of ['not_sure', 'skip', 'write_in_unmatched'] as const) {
      const a = eventToAnswer(yesno, ev({ source, optionId: source === 'skip' ? 'no' : null, rawText: 'hmm' }));
      expect(a.state).toBe('unknown');
      expect(a.value).toBeNull();
      expect(a.value).not.toBe(false);
    }
  });

  it('a chip tap and a confirmed write-in give answered values', () => {
    expect(eventToAnswer(yesno, ev({ optionId: 'yes' }))).toMatchObject({ state: 'answered', value: true, flagged: true });
    expect(eventToAnswer(yesno, ev({ optionId: 'no' }))).toMatchObject({ state: 'answered', value: false });
    expect(eventToAnswer(yesno, ev({ source: 'write_in_confirmed', optionId: 'no', rawText: 'not really' }))).toMatchObject({ state: 'answered', value: false });
  });

  it('a chip event without an option is unknown', () => {
    expect(eventToAnswer(yesno, ev({ optionId: null })).state).toBe('unknown');
  });
});

describe('chat motion constants', () => {
  it('typing delay stays inside 300-600 ms', () => {
    for (const n of [0, 10, 80, 150, 5000]) {
      const ms = typingDelayMs(n);
      expect(ms).toBeGreaterThanOrEqual(TYPING_MIN_MS);
      expect(ms).toBeLessThanOrEqual(TYPING_MAX_MS);
    }
  });

  it('reduce motion makes every duration 0', () => {
    expect(duration(260, true)).toBe(0);
    expect(duration(260, false)).toBe(260);
  });
});
