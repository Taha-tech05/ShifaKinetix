import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { REGIONS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { listIntakes } from '../server/intakeList';
import type { CareStatus, IntakeSummary } from '../server/intakeList';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { useTheme } from '../ui/ThemeProvider';
import { RetryBanner } from '../ui/feedback';
import { careError, CareError } from './careError';
import { isConcern, listFollowUpSummary } from './followUpApi';
import type { FollowUpState } from './followUpApi';
import { MyCareThread } from './MyCareThread';
import { checkReplies, hasNewReply, useReplyWatch } from './replyWatch';
import { savedOnThisPhone } from './phoneAssessment';

/** The most consultations listed. */
const MAX_CHOICES = 20;

interface Props {
  /** The patient's server connection, or null when not signed in as a patient. */
  api: ApiClient | null;
  /** An assessment just sent from this phone: offered even before the list has it. */
  recentId?: string | null;
  /** True for the shared demo account: its list holds other phones' assessments, so only the ones saved on THIS phone are shown. */
  shared: boolean;
  focused: boolean;
  initialIntakeId?: string | null;
  /** Test seam: whether this phone saved the assessment (used for the shared account only). */
  isOnThisPhone?: (intakeId: string) => Promise<boolean>;
}

/** The card status: the server's careStatus, or (older server) what the thread and the follow-up say. */
export function statusOf(i: IntakeSummary, fu: FollowUpState | undefined): CareStatus {
  if (i.careStatus) return i.careStatus;
  if (fu?.due && (fu.hours ?? 0) > 0) return 'follow_up_due';
  if (fu?.completedAt) return isConcern(fu) ? 'waiting_doctor' : 'closed';
  if (i.threadStatus === 'doctor_replied') return 'doctor_replied';
  if (i.threadStatus === 'escalated') return 'waiting_doctor';
  return 'not_sent';
}

/**
 * My Care (decision by Taha, 2026-12-05): a list of cards, one per consultation, newest first, each with the body area, the date and
 * a status (waiting for doctor, doctor replied, follow-up due, closed, not sent to a doctor). Tapping a card opens that thread with
 * its report pinned at the top; the check-in ("how are you feeling") lives inside the thread, never as the page itself.
 */
export function MyCareAssessments({ api, shared, focused, recentId = null, initialIntakeId = null, isOnThisPhone = savedOnThisPhone }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const [list, setList] = useState<IntakeSummary[] | null>(null);
  const [error, setError] = useState<CareError | null>(null);
  const [followUps, setFollowUps] = useState<Record<string, FollowUpState>>({});
  const [chosen, setChosen] = useState<string | null>(initialIntakeId);
  const latestReplies = useReplyWatch((s) => s.latest);
  const seenReplies = useReplyWatch((s) => s.seen);
  const replies = { latest: latestReplies, seen: seenReplies };
  // A route param opens that thread; a newly sent assessment clears the selection and is offered as the latest.
  const [seen, setSeen] = useState({ initial: initialIntakeId, recent: recentId });
  if (seen.initial !== initialIntakeId || seen.recent !== recentId) {
    setSeen({ initial: initialIntakeId, recent: recentId });
    setChosen(initialIntakeId !== seen.initial ? initialIntakeId : null);
  }
  const listed = !!api;
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!api || !focused) return;
    let live = true;
    listIntakes(api, 'patient')
      .then(async (v) => {
        // the shared demo account: another phone's assessments are never shown here
        const mine = shared
          ? (await Promise.all(v.intakes.map(async (i) => ((await isOnThisPhone(i.intakeId)) ? i : null)))).filter((i): i is IntakeSummary => i !== null)
          : v.intakes;
        if (live) {
          setList(mine); setError(null);
          // which of them have a doctor reply not opened yet (the tab bar keeps checking on its own polling)
          void checkReplies(api, mine.filter((i) => i.threadStatus !== null).map((i) => i.intakeId));
        }
      })
      .catch((e: unknown) => { if (live) setError(careError(e)); });
    return () => { live = false; };
  }, [api, focused, attempt, shared, isOnThisPhone]);
  // The follow-up summary is separate on purpose: an older server without the route must not stop the list loading.
  useEffect(() => {
    if (!api || !focused) return;
    let live = true;
    listFollowUpSummary(api)
      .then((v) => { if (live) setFollowUps(Object.fromEntries(v.map((f) => [f.intakeId, f]))); })
      .catch(() => { if (live) setFollowUps({}); });
    return () => { live = false; };
  }, [api, focused, attempt]);
  const retry = () => { setError(null); setAttempt((n) => n + 1); };

  const all = list ?? [];
  const choices = all.slice(0, MAX_CHOICES);
  // A just-sent assessment may not be in the list yet (or the list may be unavailable).
  const latest = recentId && !all.some((i) => i.intakeId === recentId) ? recentId : null;
  const chosenItem = all.find((i) => i.intakeId === chosen);

  // one consultation open: back to the list, then the thread with its report pinned first
  if (chosen) {
    return (
      <View style={styles.stack}>
        <Button variant="outline" label={t('care.backToChats')} onPress={() => setChosen(null)} />
        {/* keyed: another assessment starts with an empty conversation, never with the last one's messages */}
        <MyCareThread key={chosen} api={api} intakeId={chosen} focused={focused} region={chosenItem?.region} createdAt={chosenItem?.createdAt} pinReport />
      </View>
    );
  }

  // "there is no assessment" is only said once the server has said so
  if (listed && list === null && !error) return <Card tone="gray"><AppText variant="body">{t('care.listLoading')}</AppText></Card>;

  const areaName = (region: string) => (region in REGIONS ? t(`care.area.${region as RegionKey}`) : region);
  const sameDay = (a: IntakeSummary, b: IntakeSummary) => a.region === b.region && a.createdAt.slice(0, 10) === b.createdAt.slice(0, 10);
  /** The day; the time too when another card has the same area and day; and the end of the id if even the minute is shared. */
  const when = (i: IntakeSummary) => {
    const twins = choices.filter((o) => o !== i && sameDay(o, i));
    if (twins.length === 0) return [i.createdAt.slice(0, 10)];
    const time = `${i.createdAt.slice(11, 16)} UTC`;
    const sameMinute = twins.some((o) => o.createdAt.slice(11, 16) === i.createdAt.slice(11, 16));
    return [i.createdAt.slice(0, 10), time, ...(sameMinute ? [`…${i.intakeId.slice(-4)}`] : [])];
  };
  const statusColor = (s: CareStatus) => (s === 'doctor_replied' ? colors.accentText : s === 'follow_up_due' ? colors.caution : colors.muted);

  return (
    <View style={styles.stack}>
      {listed && error ? <RetryBanner testID="list-failed" message={t('care.listFailed')} onRetry={retry} /> : null}
      {!listed ? <Card tone="gray"><AppText variant="body">{t('care.threadNotConnected')}</AppText></Card> : null}
      {choices.length > 0 || latest ? <AppText variant="bodyStrong" accessibilityRole="header">{t('care.consultationsTitle')}</AppText> : null}
      {latest ? (
        <Card onPress={() => setChosen(latest)} accessibilityLabel={t('care.listRecent')}>
          <AppText variant="bodyStrong">{t('care.listRecent')}</AppText>
        </Card>
      ) : null}
      {choices.map((i) => {
        const status = statusOf(i, followUps[i.intakeId]);
        const statusText = t(`care.status.${status}` as const);
        // a doctor reply the patient has not opened yet: the card stands out (accent border, a dot and the words), until opened
        const fresh = hasNewReply(replies, i.intakeId);
        return (
          <Card key={i.intakeId} onPress={() => setChosen(i.intakeId)} tone={fresh ? 'mint' : 'white'}
            style={fresh ? { borderColor: colors.accentFill, borderWidth: 2 } : undefined}
            accessibilityLabel={[areaName(i.region), ...when(i), ...(i.doctorName ? [t('care.consultedDoctor', { name: i.doctorName })] : []), statusText, ...(fresh ? [t('care.newReply')] : [])].join(' · ')}>
            <View style={styles.row}>
              <View style={styles.grow}>
                <AppText variant="bodyStrong">{areaName(i.region)}</AppText>
                <AppText variant="secondary" color={colors.muted}>{when(i).join(' · ')}</AppText>
                {i.doctorName ? <AppText variant="secondary" color={colors.text} testID={`doctor-${i.intakeId}`}>{t('care.consultedDoctor', { name: i.doctorName })}</AppText> : null}
                {fresh ? (
                  <View style={styles.newRow} testID={`new-reply-${i.intakeId}`}>
                    <View style={[styles.dot, { backgroundColor: colors.accentFill }]} />
                    <AppText variant="secondary" color={colors.accentText}>{t('care.newReply')}</AppText>
                  </View>
                ) : null}
              </View>
              <View style={[styles.pill, { borderColor: statusColor(status) }]}>
                {status === 'follow_up_due' ? <Ionicons name="warning-outline" size={14} color={colors.caution} /> : null}
                <AppText variant="secondary" color={statusColor(status)}>{statusText}</AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} style={styles.flip} />
            </View>
          </Card>
        );
      })}
      {listed && choices.length === 0 && !latest && !error ? (
        <Card tone="gray"><AppText variant="body">{t(shared ? 'care.consultationsNone' : 'care.threadNoIntake')}</AppText></Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1, gap: 2 },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  // the chevron points the reading way in Urdu
  flip: I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : {},
});
