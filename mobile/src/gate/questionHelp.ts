// UI explanations of the existing sourced questions, not additional clinical rules.
// Draft, awaiting clinician review. Sources are displayed from the question bank.
//
// This table is the SHOULDER bank's help ("the arm", "your other shoulder"). Question ids overlap between banks, so it must never be
// looked up by id alone: helpFor(region, id) gives it for the shoulder and nothing for any other region, until that region has its
// own reviewed help text. No help is shown rather than the wrong body part.
import type { Answer, Question } from './evaluate';
import { LEGACY_REGION } from './region';
import { prefillValue } from './sessionAdapter';

export const questionHelp: Record<string, string> = {
  onset: 'Choose the closest option. An injury means something like a fall, a knock or a sudden strain.',
  unable: 'This asks whether the arm cannot move at all, not whether moving it hurts. Do not try a painful movement to answer.',
  sensation: 'Choose Yes if any of these apply, and we will ask about each one. Choose No if none apply.',
  numb: 'This is about losing feeling, not weakness or tiredness. Do not test yourself.',
  tingling: 'Pins and needles that keep going or never fully settle count as not going away.',
  inflammation: 'Choose Yes if any of these apply, and we will ask about each one. Choose No if none apply.',
  illness: 'Choose Yes if any of these apply, and we will ask about each one. Choose No if none apply.',
  swelling: 'Compare with your other shoulder.',
  temperature: 'Compare with your other arm.',
};

/** The help line for a question of a region's bank: the shoulder's table for the shoulder, none for any other region. */
export function helpFor(region: string, questionId: string): string | undefined {
  return region === LEGACY_REGION && Object.prototype.hasOwnProperty.call(questionHelp, questionId) ? questionHelp[questionId] : undefined;
}

/** Wording for a follow-up: it refers to the earlier answer, so it reads as a check, not as the same question again. */
export interface FollowUpPrompt {
  text: string;
  /** Answer chips for a yes/no follow-up, in place of plain Yes and No. */
  choices?: { label: string; value: boolean }[];
}

export function followUpPrompt(question: Question, input: readonly Answer[], region: string = LEGACY_REGION): FollowUpPrompt {
  // The "unable" follow-up names the arm and lifting: it is the shoulder's. Any other region asks its own bank's wording.
  if (question.questionId === 'unable' && region === LEGACY_REGION) {
    return {
      text: 'During the movement checks you could not do one of the movements. Earlier you said you can move this arm. Which is closer?',
      choices: [
        { label: 'It moves, but it is painful or limited', value: false },
        { label: 'I really cannot lift or move it', value: true },
      ],
    };
  }
  const earlier = prefillValue(input, question);
  if (question.questionId === 'onset') {
    const label = question.options?.find((o) => o.value === earlier)?.label.toLowerCase();
    return { text: `In your first answers you said the pain started ${label ?? 'differently'}. Which is right?` };
  }
  if (question.questionId === 'pain_score') {
    return { text: `In your first answers your pain score was ${String(earlier ?? 'different')}. What is it right now?` };
  }
  return { text: `One of your earlier answers changed. ${question.wording}` };
}
