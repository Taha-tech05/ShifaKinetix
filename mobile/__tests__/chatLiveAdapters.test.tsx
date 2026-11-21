import * as fs from 'fs';
import * as path from 'path';
import { act, create } from 'react-test-renderer';
import { eventToAnswer } from '../src/chat/adapters';
import { FREE_TEXT_COMPOSER, FREE_TEXT_ON_RED_FLAG, chatUiEnabled, devFlag, forceChatUiForTests } from '../src/chat/config';
import { basicsLive, dangerLive, followUpLive, movementFeelLive, movementTryLive, narrowingLive } from '../src/chat/liveAdapters';
import type { LiveQuestion } from '../src/chat/liveAdapters';
import { OptionChips } from '../src/chat/OptionChips';
import type { AnswerEvent } from '../src/chat/types';
import { dangerQuestions } from '../src/flow/dangerQuestions';
import { evaluate, isValidAnswer, questions as gateQuestions } from '../src/gate/evaluate';
import type { Answer } from '../src/gate/evaluate';
import { followUpQuestions } from '../src/dev/followUpQuestions';
import { discriminatorQuestions } from '../src/narrowing/bank';
import { structureQuestions } from '../src/narrowing/structureBank';
import { answered, unknown } from '../src/questions/answer';
import type { Question } from '../src/questions/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const YN = { yes: 'Yes', no: 'No' };
/** The chips the patient sees for a question, in order. */
const chips = (lq: LiveQuestion): string[] => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<OptionChips question={lq.chat} onAnswer={() => undefined} reduceMotion />);
  });
  return tree.root.findAll((n) => (n.type as unknown) === 'Pressable').map((b) => b.props.accessibilityLabel as string);
};
const chipEvent = (q: Question, id: string): AnswerEvent => ({ questionId: q.questionId, optionId: id, source: 'chip', rawText: null });

describe('flags', () => {
  it('free text is off in live builds: red-flag and composer flags are off without the dev flag', () => {
    expect(FREE_TEXT_ON_RED_FLAG).toBe(false);
    expect(FREE_TEXT_COMPOSER).toBe(false);
  });

  it('both free-text flags need __DEV__ AND EXPO_PUBLIC_DEV_ANIM=1: false when __DEV__ is false even if the env var is set', () => {
    expect(devFlag(true, '1')).toBe(true);
    expect(devFlag(false, '1')).toBe(false);
    expect(devFlag(true, undefined)).toBe(false);
    expect(devFlag(true, '0')).toBe(false);
    // the real module, loaded with the globals set the way a release build has them
    const load = (dev: boolean | undefined, env: string | undefined) => {
      const g = globalThis as { __DEV__?: boolean };
      const before = { dev: g.__DEV__, env: process.env.EXPO_PUBLIC_DEV_ANIM };
      if (dev === undefined) delete g.__DEV__;
      else g.__DEV__ = dev;
      if (env === undefined) delete process.env.EXPO_PUBLIC_DEV_ANIM;
      else process.env.EXPO_PUBLIC_DEV_ANIM = env;
      try {
        let flags = { red: false, composer: false };
        jest.isolateModules(() => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const m = require('../src/chat/config') as typeof import('../src/chat/config');
          flags = { red: m.FREE_TEXT_ON_RED_FLAG, composer: m.FREE_TEXT_COMPOSER };
        });
        return flags;
      } finally {
        if (before.dev === undefined) delete g.__DEV__;
        else g.__DEV__ = before.dev;
        if (before.env === undefined) delete process.env.EXPO_PUBLIC_DEV_ANIM;
        else process.env.EXPO_PUBLIC_DEV_ANIM = before.env;
      }
    };
    expect(load(true, '1')).toEqual({ red: true, composer: true });
    expect(load(false, '1')).toEqual({ red: false, composer: false });
    expect(load(undefined, '1')).toEqual({ red: false, composer: false });
    expect(load(true, undefined)).toEqual({ red: false, composer: false });
  });

  it('the chat is on by default (release too); EXPO_PUBLIC_CHAT_UI=0 turns it off at once, =1 keeps it on', () => {
    const before = process.env.EXPO_PUBLIC_CHAT_UI;
    try {
      forceChatUiForTests(null);
      delete process.env.EXPO_PUBLIC_CHAT_UI;
      expect(chatUiEnabled()).toBe(true);
      process.env.EXPO_PUBLIC_CHAT_UI = '0';
      expect(chatUiEnabled()).toBe(false);
      process.env.EXPO_PUBLIC_CHAT_UI = '1';
      expect(chatUiEnabled()).toBe(true);
    } finally {
      if (before === undefined) delete process.env.EXPO_PUBLIC_CHAT_UI;
      else process.env.EXPO_PUBLIC_CHAT_UI = before;
    }
  });

  it('the live chat flag can be forced for tests and goes back to its own rule', () => {
    const normal = chatUiEnabled();
    forceChatUiForTests(true);
    expect(chatUiEnabled()).toBe(true);
    forceChatUiForTests(false);
    expect(chatUiEnabled()).toBe(false);
    forceChatUiForTests(null);
    expect(chatUiEnabled()).toBe(normal);
  });
});

describe('red-flag (danger) questions', () => {
  const all = dangerQuestions();

  it('there are real danger questions to adapt', () => {
    expect(all.length).toBeGreaterThan(10);
  });

  it('chips are exactly the question options plus Not sure, and never Skip, for every danger question', () => {
    for (const q of all) {
      const lq = dangerLive(q);
      const source = q.type === 'yesno' ? ['Yes', 'No'] : q.type === 'chooseone' ? (q.options ?? []).map((o) => o.label) : [];
      expect(chips(lq)).toEqual([...source, 'Not sure']);
      expect(lq.chat.type).toBe('red_flag');
      expect(lq.chat.allow_skip).toBe(false);
      expect(lq.chat.allow_free_text).toBe(false);
      expect(lq.chat.text).toBe(q.text);
      expect(lq.chat.label).toBe(q.label);
    }
  });

  it('numeric and duration questions have no chips (the existing field stays)', () => {
    const numeric = all.filter((q) => q.type === 'scale0to10' || q.type === 'duration');
    expect(numeric.length).toBeGreaterThan(0);
    for (const q of numeric) expect(dangerLive(q).chat.input).toBe('numeric');
  });

  it('Skip stays hidden even when asked for through the flags', () => {
    const q = all.find((x) => x.type === 'yesno')!;
    expect(chips(dangerLive(q, { freeTextOnRedFlag: true }))).not.toContain('Skip');
  });

  it('custom follow-up choices keep their own labels and values', () => {
    const q = all.find((x) => x.questionId === 'unable')!;
    const choices = [
      { label: 'It moves, but it is painful or limited', value: false },
      { label: 'I really cannot lift or move it', value: true },
    ];
    const lq = dangerLive(q, { choices, text: 'follow-up wording' });
    expect(chips(lq)).toEqual([...choices.map((c) => c.label), 'Not sure']);
    expect(lq.valueOf('c0')).toBe(false);
    expect(lq.valueOf('c1')).toBe(true);
    expect(lq.chat.text).toBe('follow-up wording');
  });

  it('a tapped chip gives the same answer the old UI saved: yes/no values and choice values', () => {
    for (const q of all) {
      const lq = dangerLive(q);
      if (q.type === 'yesno') {
        expect(eventToAnswer(q, chipEvent(q, 'yes'))).toEqual(answered(q, true));
        expect(lq.valueOf('yes')).toBe(true);
        expect(lq.valueOf('no')).toBe(false);
      }
      if (q.type === 'chooseone') for (const o of q.options ?? []) expect(lq.valueOf(o.id)).toBe(o.id);
    }
  });

  it('Not sure saves unknown with a null value, never false', () => {
    const q = all.find((x) => x.type === 'yesno')!;
    const a = eventToAnswer(q, { questionId: q.questionId, optionId: null, source: 'not_sure', rawText: null });
    expect(a).toEqual(unknown(q));
    expect(a.value).toBeNull();
  });
});

describe('numeric red-flag questions answered with Not sure', () => {
  const numeric = gateQuestions.filter((q) => q.type === 'number' || q.type === 'duration');

  it('there are numeric / duration danger questions', () => {
    expect(numeric.length).toBeGreaterThan(0);
  });

  it('the new UI gives the same unknown answer, and the same gate input and result, as the old UI (save(null))', () => {
    for (const gq of numeric) {
      const app = dangerQuestions().find((q) => q.questionId === gq.questionId)!;
      const lq = dangerLive(app);
      expect(lq.chat.input).toBe('numeric');
      expect(chips(lq)).toEqual(['Not sure']); // no chips of its own, no Skip
      // old UI: SafetyQuestionnaire.save(null) -> { questionId, type: question.type, value: null, state: 'unknown' }
      const old: Answer = { questionId: gq.questionId, type: gq.type, value: null, state: 'unknown' };
      // new UI: the Not sure event, turned into an answer; the gate type is the question's own
      const fresh = eventToAnswer(app, { questionId: app.questionId, optionId: null, source: 'not_sure', rawText: null });
      const viaNew: Answer = { questionId: fresh.questionId, type: gq.type, value: fresh.value, state: fresh.state };
      expect(viaNew).toEqual(old);
      expect(viaNew.value).toBeNull();
      expect(viaNew.state).toBe('unknown');
      expect(isValidAnswer(viaNew)).toBe(isValidAnswer(old));
      expect(evaluate([viaNew])).toEqual(evaluate([old]));
    }
  });
});

describe('red-flag registry: every bank in shared/ (not a fixed list)', () => {
  const shared = path.join(__dirname, '..', '..', 'shared');
  const banks = fs.readdirSync(shared).filter((f) => /^questions_.*\.json$/.test(f));
  type Raw = { questionId: string; type: string; wording: string; label?: string; source?: string; options?: { value: string; label: string }[] };
  const read = (file: string) => (JSON.parse(fs.readFileSync(path.join(shared, file), 'utf8')) as { questions: Raw[] }).questions;
  const toApp = (r: Raw): Question => {
    if (r.type !== 'yesno' && r.type !== 'choice' && r.type !== 'number' && r.type !== 'duration') throw new Error(`unknown question type "${r.type}" in a red-flag bank: add it to the chat adapter first`);
    return {
      questionId: r.questionId,
      type: r.type === 'choice' ? 'chooseone' : r.type === 'number' ? 'scale0to10' : r.type,
      text: r.wording,
      options: r.options?.map((o) => ({ id: o.value, label: o.label })),
      label: r.label,
      source: r.source,
    };
  };

  it('finds the red-flag banks (one per region, as they are added)', () => {
    expect(banks.length).toBeGreaterThan(0);
  });

  it('no question of any bank ever gets Skip, in the adapter or on screen, even with every flag on', () => {
    let checked = 0;
    for (const file of banks) {
      for (const raw of read(file)) {
        const q = toApp(raw);
        for (const freeText of [false, true]) {
          const lq = dangerLive(q, { freeTextOnRedFlag: freeText });
          expect(lq.chat.type).toBe('red_flag');
          expect(lq.chat.allow_skip).toBe(false);
          expect(chips(lq)).not.toContain('Skip');
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('the questions the app asks are all part of the registry', () => {
    const ids = new Set(banks.flatMap((f) => read(f).map((q) => q.questionId)));
    for (const q of dangerQuestions()) expect(ids.has(q.questionId)).toBe(true);
  });
});

describe('basics', () => {
  const when: Question = { questionId: 'Q_BASICS_WHEN', type: 'chooseone', text: 'When did it start?', label: 'draft, awaiting clinician review' };
  const now: Question = { questionId: 'Q_BASICS_PAIN_NOW', type: 'scale0to10', text: 'Pain right now', label: 'draft, awaiting clinician review' };

  it('a choice question shows exactly the options it is given plus Not sure, no Skip', () => {
    const lq = basicsLive(when, [{ id: 'today', label: 'Today' }, { id: 'this_week', label: 'This week' }, { id: 'longer', label: 'Longer ago' }]);
    expect(chips(lq)).toEqual(['Today', 'This week', 'Longer ago', 'Not sure']);
    expect(lq.chat.type).toBe('basics');
    expect(lq.valueOf('this_week')).toBe('this_week');
  });

  it('the pain scale is 0 to 10 plus Not sure, and saves a number', () => {
    const lq = basicsLive(now);
    expect(chips(lq)).toEqual([...Array.from({ length: 11 }, (_, i) => String(i)), 'Not sure']);
    expect(lq.valueOf('7')).toBe(7);
    expect(eventToAnswer(now, { ...chipEvent(now, '7') })).toMatchObject({ state: 'answered' });
  });
});

describe('narrowing, structure and follow-up questions', () => {
  it('every discriminator and structure question: Yes, No, Not sure and Skip, saving true/false/unknown like the old screen', () => {
    const list = [...discriminatorQuestions('en'), ...structureQuestions('en')];
    expect(list.length).toBeGreaterThan(5);
    for (const q of list) {
      const lq = narrowingLive(q, YN);
      expect(chips(lq)).toEqual(['Yes', 'No', 'Not sure', 'Skip']);
      expect(lq.chat.type).toBe('narrowing');
      expect(lq.valueOf('yes')).toBe(true);
      expect(lq.valueOf('no')).toBe(false);
      expect(eventToAnswer(q, chipEvent(q, 'yes'))).toEqual(answered(q, true));
      expect(eventToAnswer(q, chipEvent(q, 'no'))).toEqual(answered(q, false));
      // Skip and Not sure both save unknown
      expect(eventToAnswer(q, { questionId: q.questionId, optionId: null, source: 'skip', rawText: null })).toEqual(unknown(q));
      expect(eventToAnswer(q, { questionId: q.questionId, optionId: null, source: 'not_sure', rawText: null })).toEqual(unknown(q));
    }
  });

  it('follow-up questions show exactly their own options', () => {
    const list = followUpQuestions('en').filter((q) => (q.options ?? []).length > 0);
    expect(list.length).toBeGreaterThan(0);
    for (const q of list) {
      const lq = followUpLive(q);
      expect(chips(lq)).toEqual([...(q.options ?? []).map((o) => o.label), 'Not sure', 'Skip']);
      for (const o of q.options ?? []) expect(lq.valueOf(o.id)).toBe(o.id);
    }
  });
});

describe('movements', () => {
  const m = { id: 'sideways_raise', name: 'Raise your arm sideways', instruction: 'Lift the arm out to the side.' };

  it('try step: "I tried it" and Skip only (the old screen had no Not sure there)', () => {
    const lq = movementTryLive(m, { tried: 'I tried it' });
    expect(chips(lq)).toEqual(['I tried it', 'Skip']);
    expect(lq.chat.type).toBe('movement');
    expect(lq.chat.input).not.toBe('multi');
  });

  it('feel step: the four feelings (several can be picked), Not sure and Skip', () => {
    const lq = movementFeelLive(m, { title: 'What did you feel?', noPain: 'No pain', pain: 'Pain', weak: 'Weak', couldNot: 'Could not do it' });
    expect(chips(lq)).toEqual(['No pain', 'Pain', 'Weak', 'Could not do it', 'Not sure', 'Skip']);
    expect(lq.chat.input).toBe('multi');
  });

  it('the question after a movement is a narrowing question', () => {
    const q = discriminatorQuestions('en')[0];
    expect(chips(narrowingLive(q, YN))).toEqual(['Yes', 'No', 'Not sure', 'Skip']);
  });
});
