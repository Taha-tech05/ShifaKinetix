import { bankFor } from '../gate/evaluate';
import { gateRegion } from '../gate/region';
import type { Question } from '../questions/types';
import { useSession } from '../store/session';

/**
 * Presentation adapter; the safety screens preserve canonical types and values. The questions come from the bank of the chosen region
 * (the same bank the gate judges with): question ids repeat between regions, so a lookup in any other bank would show the wrong
 * choices. A region with no bank gets no questions.
 */
export function dangerQuestions(regionId: string | null | undefined = useSession.getState().selection?.regionId): Question[] {
  return (bankFor(gateRegion(regionId))?.questions ?? []).map((q) => ({
    questionId: q.questionId, type: q.type === 'choice' ? 'chooseone' : q.type === 'number' ? 'scale0to10' : q.type as 'yesno' | 'duration',
    text: q.wording, isKeyDangerQuestion: q.required,
    options: q.options?.map((o) => ({ id: o.value, label: o.label })),
    source: q.source, label: q.label,
  }));
}
export function unknownDangerQuestions(answers: { questionId: string; state: string }[]): Question[] {
  const unknown = new Set(answers.filter((a) => a.state === 'unknown').map((a) => a.questionId));
  return dangerQuestions().filter((q) => q.isKeyDangerQuestion && unknown.has(q.questionId));
}
