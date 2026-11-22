import type { Feel } from '../movement/result';
import { answered, unknown } from '../questions/answer';
import type { Question, QuestionResult } from '../questions/types';
import { resolveFlags } from './adapters';
import type { ChatOption, ChatQuestion } from './types';

/**
 * Adapters from every question source of the LIVE app to the chat's ChatQuestion. Presentation only: the source questions and their
 * answer values are not changed. `valueOf` turns the id of a tapped chip back into exactly the value the old UI passed to its handler,
 * so the new UI emits the same answers.
 */
export interface LiveQuestion {
  chat: ChatQuestion;
  /** The value the old screen saved for this option id (true/false for yes/no, the option value for a choice, a number for a scale). */
  valueOf: (optionId: string) => unknown;
}

export interface YesNoLabels {
  yes: string;
  no: string;
}

const YES = 'yes';
const NO = 'no';

const yesNo = (l: YesNoLabels): ChatOption[] => [
  { id: YES, label: l.yes },
  { id: NO, label: l.no },
];
const yesNoValue = (id: string): unknown => (id === YES ? true : id === NO ? false : null);
const idValue = (id: string): unknown => id;

interface Base {
  needsBody?: boolean;
  freeTextOnRedFlag?: boolean;
}

/**
 * The red-flag questions (SafetyQuestionnaire). `q` comes from flow/dangerQuestions (yesno, chooseone, scale0to10, duration).
 * `choices` are the custom answer chips of a follow-up prompt (their own labels and values). Skip is never offered, free text only
 * with FREE_TEXT_ON_RED_FLAG.
 */
export function dangerLive(q: Question, opts: Base & { yesNoLabels?: YesNoLabels; choices?: { label: string; value: boolean }[]; text?: string } = {}): LiveQuestion {
  let options: ChatOption[] = [];
  let valueOf: (id: string) => unknown = idValue;
  let input: ChatQuestion['input'] = 'options';
  if (q.type === 'yesno') {
    if (opts.choices) {
      options = opts.choices.map((c, i) => ({ id: `c${i}`, label: c.label }));
      valueOf = (id) => opts.choices?.[Number(id.slice(1))]?.value ?? null;
    } else {
      options = yesNo(opts.yesNoLabels ?? { yes: 'Yes', no: 'No' });
      valueOf = yesNoValue;
    }
  } else if (q.type === 'chooseone') {
    options = (q.options ?? []).map((o) => ({ id: o.id, label: o.label }));
  } else {
    input = 'numeric'; // a number or a duration: typed into the existing field, no chips
  }
  const flags = resolveFlags({ type: 'red_flag', allowSkip: false, freeTextOnRedFlag: opts.freeTextOnRedFlag });
  return {
    chat: { id: q.questionId, type: 'red_flag', text: opts.text ?? q.text, options, input, ...flags, needs_body: false, label: q.label, source: q.source },
    valueOf,
  };
}

/** The symptom basics. A scale0to10 question gets 0..10; a choice gets the (already translated) options it is given. No Skip. */
export function basicsLive(q: Question, options?: ChatOption[]): LiveQuestion {
  const scale = q.type === 'scale0to10';
  const chips = scale ? Array.from({ length: 11 }, (_, i) => ({ id: String(i), label: String(i) })) : (options ?? q.options ?? []);
  return {
    chat: { id: q.questionId, type: 'basics', text: q.text, options: chips, ...resolveFlags({ type: 'basics' }), needs_body: false, label: q.label, source: q.source },
    valueOf: scale ? (id) => Number(id) : idValue,
  };
}

/** A yes/no narrowing question (muscle discriminators and the structure-type questions). Not sure and Skip both mean unknown. */
export function narrowingLive(q: Question, labels: YesNoLabels, opts: Base = {}): LiveQuestion {
  return {
    chat: { id: q.questionId, type: 'narrowing', text: q.text, options: yesNo(labels), ...resolveFlags({ type: 'narrowing' }), needs_body: opts.needsBody ?? true, label: q.label, source: q.source },
    valueOf: yesNoValue,
  };
}

/** A multiple-choice follow-up question (src/dev/followUpQuestions): exactly its own options. */
export function followUpLive(q: Question, opts: Base = {}): LiveQuestion {
  return {
    chat: { id: q.questionId, type: 'narrowing', text: q.text, options: (q.options ?? []).map((o) => ({ id: o.id, label: o.label })), ...resolveFlags({ type: 'narrowing' }), needs_body: opts.needsBody ?? false, label: q.label, source: q.source },
    valueOf: idValue,
  };
}

/**
 * The answer saved for a tap, built exactly as the old screen built it: `answered(question, value)` for a chip, `unknown(question)` for
 * Not sure and Skip (and for text that matched nothing). Never false, never 0.
 */
export function liveAnswer(question: Question, lq: LiveQuestion, event: { optionId: string | null; source: 'chip' | 'not_sure' | 'skip' | 'write_in_confirmed' | 'write_in_unmatched' }): QuestionResult {
  if ((event.source !== 'chip' && event.source !== 'write_in_confirmed') || event.optionId === null) return unknown(question);
  const value = lq.valueOf(event.optionId);
  return value === null ? unknown(question) : answered(question, value);
}

/** The first part of a movement: look at it and try it. The only answers are "I tried it" and Skip; there is no Not sure here. */
export function movementTryLive(m: { id: string; name: string; instruction: string }, labels: { tried: string }, opts: Base & { label?: string } = {}): LiveQuestion {
  return {
    chat: {
      id: `${m.id}:try`,
      type: 'movement',
      text: `${m.name}\n${m.instruction}`,
      options: [{ id: 'tried', label: labels.tried }],
      allow_not_sure: false,
      ...resolveFlags({ type: 'movement' }),
      needs_body: opts.needsBody ?? true,
      label: opts.label,
    },
    valueOf: idValue,
  };
}

/**
 * The movement answer for the feelings picked (the same value the old screen built: "No pain" alone = felt nothing; otherwise pain / weak / could not
 * are set by what was picked). Not sure and Skip are not here: they are { kind: 'unsure' } and { kind: 'skip' }, both state unknown.
 */
export function feelFromIds(ids: readonly string[]): Feel {
  return { kind: 'felt', pain: ids.includes('pain'), weak: ids.includes('weak'), couldNot: ids.includes('couldNot') };
}

/** What the patient felt during a movement: several can be picked at once (then Done); Not sure and Skip answer at once. */
export const FEEL_IDS = ['noPain', 'pain', 'weak', 'couldNot'] as const;
export function movementFeelLive(m: { id: string; name: string }, labels: { title: string } & Record<(typeof FEEL_IDS)[number], string>, opts: Base & { label?: string } = {}): LiveQuestion {
  return {
    chat: {
      id: `${m.id}:feel`,
      type: 'movement',
      text: `${m.name}\n${labels.title}`,
      options: FEEL_IDS.map((id) => ({ id, label: labels[id] })),
      input: 'multi',
      ...resolveFlags({ type: 'movement' }),
      needs_body: opts.needsBody ?? true,
      label: opts.label,
    },
    valueOf: idValue,
  };
}

/**
 * "Where did you feel it?" after Pain. The options come from the movement's pain_zones (data), several can be picked then Done; Not sure and Skip
 * answer at once. UI-side only: nothing here touches the movement result or the gate.
 */
export function painZoneLive(m: { id: string; name: string }, zones: readonly { id: string; label: string }[], title: string, opts: Base & { label?: string } = {}): LiveQuestion {
  return {
    chat: {
      id: `${m.id}:where`,
      type: 'movement',
      text: `${m.name}
${title}`,
      options: zones.map((z) => ({ id: z.id, label: z.label })),
      input: 'multi',
      ...resolveFlags({ type: 'movement' }),
      needs_body: opts.needsBody ?? true,
      label: opts.label,
    },
    valueOf: idValue,
  };
}

/**
 * The pointing version of "Where did you feel it?": the patient taps the body; the chat only asks Confirm / Adjust, "anything else", or says they
 * cannot point. One question per step (the version is in the id, so the sheet and the picked chip reset after each step).
 */
export type PinPrompt = 'tap' | 'confirm' | 'more';
export function painPinLive(m: { id: string; name: string }, prompt: PinPrompt, version: number, text: string, options: readonly ChatOption[], opts: Base & { label?: string } = {}): LiveQuestion {
  return {
    chat: {
      id: `${m.id}:where:${prompt}:${version}`,
      type: 'movement',
      text: `${m.name}
${text}`,
      options: [...options],
      allow_not_sure: false,
      ...resolveFlags({ type: 'movement' }),
      needs_body: false, // the body is already on screen and is the answer
      label: opts.label,
    },
    valueOf: idValue,
  };
}

/** The yes/no question asked after a movement (a discriminator or structure question). Same as a narrowing question. */
export const movementQuestionLive = narrowingLive;
