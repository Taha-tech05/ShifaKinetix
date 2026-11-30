import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { describeBasics } from '../app/report/basics';
import { chatUiEnabled } from '../chat/config';
import type { TKey } from '../i18n';
import type { Answer } from '../gate/evaluate';
import { bankFor } from '../gate/evaluate';
import { gateRegion } from '../gate/region';
import type { Question as GateQuestion } from '../gate/evaluate';
import { narrowingRegion } from '../narrowing/regionData';
import { localized } from '../movement/movements';
import { findGuidedMovement } from '../movement/regionMovements';
import { discriminatorQuestions } from '../narrowing/bank';
import { structureQuestions } from '../narrowing/structureBank';
import { regionLabel } from '../regions/labels';
import { useSession } from '../store/session';
import { useT } from '../store/settings';
import { BotBubble, UserBubble } from './chat';
import { Chip } from './Chip';

type T = (key: TKey, params?: Record<string, string | number>) => string;

const MOVEMENT_LABELS: Record<string, TKey> = { noPain: 'movement.noPain', pain: 'movement.pain', weak: 'movement.weak', couldNot: 'movement.couldNot', unsure: 'answer.notSure', skip: 'movement.skip' };

/** What the patient said, in words. Read-only: it only formats answers that are already saved. */
function answerText(a: Answer, t: T, gateQuestions: GateQuestion[]): string {
  if (a.state === 'unknown' || a.value === null) return t('answer.notSure');
  if (typeof a.value === 'boolean') return a.value ? t('answer.yes') : t('answer.no');
  const gate = gateQuestions.find((q) => q.questionId === a.questionId);
  if (gate?.options) return gate.options.find((o) => o.value === a.value)?.label ?? String(a.value);
  if (gate?.unit) return `${a.value} ${gate.unit}`;
  return String(a.value);
}

export interface Pair {
  key: string;
  question: string;
  answer: string;
  /** Set for an answer to a fixed safety question: the id that the safety screen can reopen. */
  safetyId?: string;
}

/**
 * The conversation so far, built only from answers that are already saved (read-only): the confirmed spot, the basics, the safety
 * answers, the follow-up questions and the movements. The question being asked now (and the ones its route draws itself) are left out.
 * Every pair has a stable key, so the list below can append without rebuilding.
 */
export function useChatPairs(exclude: string[], afterConfirm: boolean): Pair[] {
  const t = useT();
  const selection = useSession((s) => s.selection);
  const answers = useSession((s) => s.answers);
  const history = useSession((s) => s.history);
  const excludeKey = exclude.join('|');
  return useMemo<Pair[]>(() => {
    const out: Pair[] = [];
    const label = selection ? regionLabel(selection.regionId, selection.subRegionId) : null;
    if (afterConfirm && label) out.push({ key: 'spot', question: t('scene.youSelected', { label }), answer: t('confirm.yes') });
    const live = history.filter((h) => !h.supersededAt);
    const liveIds = new Set(live.map((h) => h.id));
    const region = narrowingRegion(selection?.regionId);
    const narrowing = [...structureQuestions(undefined, region), ...discriminatorQuestions(undefined, region)];
    // the safety wording of the chosen region: question ids repeat between regions
    const gateQuestions = bankFor(gateRegion(selection?.regionId))?.questions ?? [];
    for (const a of answers) {
      if (exclude.includes(a.questionId) || liveIds.has(a.questionId)) continue;
      const basics = describeBasics(a, t);
      if (basics) {
        out.push({ key: a.questionId, ...basics });
        continue;
      }
      const gate = gateQuestions.find((q) => q.questionId === a.questionId);
      if (gate) out.push({ key: a.questionId, question: gate.wording, answer: answerText(a, t, gateQuestions), safetyId: a.questionId });
    }
    for (const h of live) {
      if (exclude.includes(h.id)) continue;
      if (h.kind === 'movement') {
        const m = findGuidedMovement(h.id);
        const words = h.label.split('+').map((k) => (MOVEMENT_LABELS[k] ? t(MOVEMENT_LABELS[k]) : k));
        out.push({ key: `m-${h.id}`, question: m ? localized(m.name) : h.id, answer: words.join(' + ') });
      } else if (h.answer) {
        const q = narrowing.find((x) => x.questionId === h.id);
        if (q) out.push({ key: `q-${h.id}`, question: q.text, answer: answerText(h.answer, t, gateQuestions) });
      }
    }
    return out;
  }, [selection, answers, history, excludeKey, afterConfirm, t]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** One answered question: the bot bubble, then the patient's answer. With `onChange`, a way to answer it again. */
export function PairView({ pair, onChange }: { pair: Pair; onChange?: () => void }) {
  const t = useT();
  return (
    <View style={styles.pair}>
      <BotBubble>{pair.question}</BotBubble>
      <UserBubble text={pair.answer} avatar={chatUiEnabled()} />
      {onChange ? (
        <Chip compact emphasis="quiet" label={t('chat.change')} accessibilityLabel={`${t('chat.change')}: ${pair.question}`}
          onPress={onChange} style={styles.change} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ pair: { gap: 8 }, change: { alignSelf: 'flex-end' } });
