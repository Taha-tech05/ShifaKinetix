import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Screen } from '../components/Screen';
import { t as translate } from '../i18n';
import { bankFor } from '../gate/evaluate';
import type { AuditTrail } from '../reports/validation';
import { useServer } from '../server/connection';
import { DoctorRequired, useDoctorApi } from '../server/doctorAccess';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { RetryBanner } from '../ui/feedback';
import { GlassCard } from '../ui/GlassCard';
import { SkeletonLines } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { answerChanges, auditTabs, snapshots } from './auditModel';
import type { AuditTab } from './auditModel';
import { prettyId } from './assessment';

const TAB_LABEL = { gate: 'doctorUi.auditGate', answers: 'doctorUi.auditAnswers', snapshots: 'doctorUi.auditSnapshots', views: 'doctorUi.auditViews' } as const;
const stamp = (iso: string) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

/** One step of the vertical timeline (dot, rail, body), the same look as the audit stepper in the doctor chat's facts card. */
function Step({ dot, last, children }: { dot: string; last: boolean; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.step}>
      <View style={styles.rail} importantForAccessibility="no">
        <View style={[styles.dot, { backgroundColor: dot, borderColor: colors.cardFill }]} />
        {last ? null : <View style={[styles.line, { backgroundColor: colors.line }]} />}
      </View>
      <View style={styles.stepBody}>{children}</View>
    </View>
  );
}

/** The audit of one case (the one chosen in the Audit tab or opened from a report): a timeline in four tabs. Only tabs with entries are offered. */
export function AuditView() {
  const { colors } = useTheme();
  const doctor = useDoctorApi();
  const t = useT();
  const id = useServer((s) => s.lookupId);
  const api = doctor?.api;
  const [state, setState] = useState<{ audit?: AuditTrail; error?: string }>({});
  const [tab, setTab] = useState<AuditTab>('gate');
  const [technical, setTechnical] = useState(false);
  // Retry is the doctor's own tap: it asks for the same audit again (the server records each view)
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!api || !id) return;
    let active = true;
    api.audit(id)
      .then((audit) => { if (active) setState({ audit }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : translate('serverUi.auditError') }); });
    return () => { active = false; };
  }, [api, id, attempt]);
  const a = state.audit;
  const tabs = useMemo(() => (a ? auditTabs(a) : []), [a]);
  const changes = useMemo(() => (a ? answerChanges(a.answerHistory) : []), [a]);
  const snaps = useMemo(() => (a ? snapshots(a.contextHistory) : []), [a]);
  if (!doctor || !id) return <DoctorRequired title={t('serverUi.auditTrail')} />;
  const shown: AuditTab | null = a ? (tabs.includes(tab) ? tab : tabs[0] ?? null) : null;
  const bank = bankFor(a?.region);
  const answerText = (answer: Record<string, unknown>) => {
    if (answer.state === 'unknown' || answer.value === null || answer.value === undefined) return t('doctorAudit.notSure');
    if (answer.value === true) return t('doctorAudit.yes');
    if (answer.value === false) return t('doctorAudit.no');
    return typeof answer.value === 'string' || typeof answer.value === 'number' ? String(answer.value) : t('doctorAudit.recorded');
  };
  const answerLabel = (value: string) => value === 'true' ? t('doctorAudit.yes') : value === 'false' ? t('doctorAudit.no') : value === 'unknown' ? t('doctorAudit.notSure') : value;
  const verdictDot = (v: string) => (v === 'RED_FLAG' ? colors.danger : v === 'CLARIFY' ? colors.cautionBase : colors.safeBase);
  const verdictLabel = (v: string) => t(v === 'RED_FLAG' ? 'serverUi.chipUrgent' : v === 'CLARIFY' ? 'serverUi.chipNotSure' : 'serverUi.chipSafe');
  const actionLabel = (action: string) => {
    const keys: Record<string, string> = { viewed_doctor_report: 'actionReport', viewed_audit: 'actionAudit', viewed_thread: 'actionThread', took_case: 'actionTake', acknowledged_case: 'actionAcknowledge', replied_to_sent_case: 'actionReply', followed_up_sent_case: 'actionFollowUp', regenerated_draft: 'actionDraft', edited_draft: 'actionEdit', approved_reply: 'actionApprove' };
    return t(`doctorAudit.${keys[action] ?? 'actionOther'}` as 'doctorAudit.actionOther');
  };
  return (
    <Screen title={t('serverUi.auditTrail')} roleLabel={t('serverUi.roleDoctorChip')} onBack={() => router.back()}>
      <AppText variant="secondary" color={colors.muted}>{t('serverUi.auditIntro', { id })}</AppText>
      <AppText variant="secondary" color={colors.muted}>{t('serverUi.demoNote')}</AppText>
      {!a && !state.error ? (
        <View accessibilityRole="alert" accessibilityLabel={t('serverUi.auditLoading')} style={styles.loading}>
          <AppText variant="secondary" color={colors.muted}>{t('ux.auditSyncing')}</AppText>
          <SkeletonLines label={t('serverUi.auditLoading')} />
        </View>
      ) : null}
      {state.error ? <RetryBanner message={t('serverUi.auditUnavailable', { error: state.error })} onRetry={() => { setState({}); setAttempt((n) => n + 1); }} /> : null}
      {a ? (
        <>
          {tabs.length === 0 ? <AppText color={colors.muted}>{t('doctorUi.auditNothing')}</AppText> : null}
          <View style={styles.tabs} accessibilityRole="tablist">
            {tabs.map((k) => <Chip key={k} label={t(TAB_LABEL[k])} selected={shown === k} onPress={() => setTab(k)} />)}
          </View>
          {shown ? <GlassCard style={styles.timeline}>
          {shown === 'gate' ? a.gateRuns.map((r, i) => (
            <Step key={r.id} dot={verdictDot(r.verdict)} last={i === a.gateRuns.length - 1}>
              <AppText variant="secondary" color={colors.muted}>{stamp(r.ts)}</AppText>
              <AppText variant="bodyStrong">{verdictLabel(r.verdict)}</AppText>
              {r.firedRules.length === 0 ? <AppText variant="secondary">{t('doctorReport.noRules')}</AppText> : null}
              {r.firedRules.map((f) => (
                <View key={f.ruleId}>
                  <AppText>{f.ruleId === 'INPUT_INVALID' ? t('doctorUi.ruleInvalid') : f.reason}</AppText>
                </View>
              ))}
            </Step>
          )) : null}
          {shown === 'answers' ? a.answerHistory.map((entry, i) => {
            const wording = bank?.questions.find((q) => q.questionId === entry.questionId)?.wording ?? t('doctorAudit.additionalAnswer');
            const change = changes.find((c) => c.seq === entry.seq);
            return <Step key={entry.seq} dot={change ? colors.cautionBase : colors.accent} last={i === a.answerHistory.length - 1}>
              <AppText variant="secondary" color={colors.muted}>{stamp(entry.receivedAt)}</AppText>
              <AppText variant="bodyStrong">{wording}</AppText>
              <AppText>{change ? t('doctorUi.auditChange', { from: answerLabel(change.from), to: answerText(entry.answer) }) : answerText(entry.answer)}</AppText>
            </Step>;
          }) : null}
          {shown === 'snapshots' ? snaps.map((s, i) => (
            <Step key={s.seq} dot={colors.accent} last={i === snaps.length - 1}>
              <AppText variant="bodyStrong">{stamp(s.at)}</AppText>
              <AppText variant="secondary" color={colors.muted}>{t('doctorUi.auditSnapshotLine', { movements: s.movements, answers: s.answers, narrowing: s.narrowing })}</AppText>
            </Step>
          )) : null}
          {shown === 'views' ? a.doctorActions.map((d, i) => (
            <Step key={d.id} dot={colors.ai} last={i === a.doctorActions.length - 1}>
              <AppText variant="secondary" color={colors.muted}>{stamp(d.at)}</AppText>
              <AppText variant="bodyStrong">{actionLabel(d.action)}</AppText>
              {technical ? <AppText variant="secondary" color={colors.muted}>{`${d.doctorId} · ${d.action}`}</AppText> : null}
            </Step>
          )) : null}
          </GlassCard> : null}
          {shown === 'gate' || shown === 'views' ? <>
            <Pressable accessibilityRole="button" accessibilityLabel={t(technical ? 'doctorAudit.hideTechnical' : 'doctorAudit.showTechnical')}
              accessibilityState={{ expanded: technical }} onPress={() => setTechnical((v) => !v)} style={styles.toggle}>
              <AppText variant="secondary" color={colors.muted}>{t(technical ? 'doctorAudit.hideTechnical' : 'doctorAudit.showTechnical')}</AppText>
            </Pressable>
            {technical && shown === 'gate' ? a.gateRuns.map((r) => <GlassCard key={`technical-${r.id}`} airy>
              <AppText variant="secondary" color={colors.muted}>{`${t('doctorUi.auditCause', { cause: r.cause })} · ${t('serverUi.ruleVersion', { version: r.ruleVersion })}`}</AppText>
              {r.firedRules.map((f) => <AppText key={f.ruleId} variant="secondary" color={colors.muted}>{`${f.ruleId} · ${f.source}`}</AppText>)}
            </GlassCard>) : null}
          </> : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  loading: { gap: 8 },
  timeline: { paddingBottom: 6 },
  step: { flexDirection: 'row', gap: 10 },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 4 },
  line: { flex: 1, width: 2, marginVertical: 2 },
  stepBody: { flex: 1, gap: 2, paddingBottom: 14 },
  toggle: { minHeight: 44, justifyContent: 'center' },
});
