import { answered, unknown } from '../questions/answer';
import type { Question, QuestionResult } from '../questions/types';
import { FREE_TEXT_ON_RED_FLAG } from './config';
import type { AnswerEvent, ChatOption, ChatQuestion, ChatQuestionType } from './types';

export interface AdaptOptions {
  /** Which part of the flow the question belongs to. */
  type: ChatQuestionType;
  /** The question refers to something on the 3D body. */
  needsBody?: boolean;
  /** Labels for a yes/no question that has no options of its own (already translated by the caller). */
  yesNoLabels?: { yes: string; no: string };
  /** Free text is allowed by the screen. Red-flag questions additionally need the FREE_TEXT_ON_RED_FLAG flag. */
  allowFreeText?: boolean;
  /** Test/dev override of the red-flag free-text flag. */
  freeTextOnRedFlag?: boolean;
  /** Skip is wanted by the screen. Ignored (forced off) for red_flag. */
  allowSkip?: boolean;
}

/**
 * Safety rules of the presentation, in one place:
 *  - red_flag never allows Skip, whatever the caller or a fixture says;
 *  - red_flag allows free text only when the flag is on;
 *  - "Not sure" is not an option here: the chips always add it (it means unknown).
 */
export function resolveFlags(opts: AdaptOptions): { allow_free_text: boolean; allow_skip: boolean } {
  const redFlag = opts.type === 'red_flag';
  const flag = opts.freeTextOnRedFlag ?? FREE_TEXT_ON_RED_FLAG;
  return {
    allow_skip: redFlag ? false : (opts.allowSkip ?? opts.type !== 'basics'),
    allow_free_text: redFlag ? flag && (opts.allowFreeText ?? true) : (opts.allowFreeText ?? true),
  };
}

/** Existing app Question -> ChatQuestion. The shared files and the Question type are not changed. */
export function toChatQuestion(q: Question, opts: AdaptOptions): ChatQuestion {
  let options: ChatOption[] = q.options?.map((o) => ({ id: o.id, label: o.label })) ?? [];
  if (options.length === 0 && q.type === 'yesno' && opts.yesNoLabels) {
    options = [
      { id: 'yes', label: opts.yesNoLabels.yes },
      { id: 'no', label: opts.yesNoLabels.no },
    ];
  }
  return {
    id: q.questionId,
    type: opts.type,
    text: q.text,
    options,
    ...resolveFlags(opts),
    needs_body: opts.needsBody ?? false,
    label: q.label,
    source: q.source,
  };
}

/** Force the safety rules on any ChatQuestion (for example one that comes from a fixture or a future data source). */
export function enforceChatRules(q: ChatQuestion, freeTextOnRedFlag: boolean = FREE_TEXT_ON_RED_FLAG): ChatQuestion {
  if (q.type !== 'red_flag') return q;
  return { ...q, allow_skip: false, allow_free_text: q.allow_free_text && freeTextOnRedFlag };
}

/**
 * Chat answer -> existing Answer (shared format 1). Only an explicit chip tap, or a confirmed write-in, gives an answered value.
 * Not sure, Skip and unmatched text are state "unknown" with a null value: never false, never 0.
 */
export function eventToAnswer(question: Question, event: AnswerEvent): QuestionResult {
  if ((event.source !== 'chip' && event.source !== 'write_in_confirmed') || event.optionId === null) return unknown(question);
  const value = question.type === 'yesno' ? (event.optionId === 'yes' ? true : event.optionId === 'no' ? false : null) : event.optionId;
  return value === null ? unknown(question) : answered(question, value);
}
