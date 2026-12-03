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
import { Problem } from '../server/ServerScreen';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { answerChanges, auditTabs, snapshots } from './auditModel';
import type { AuditTab } from './auditModel';
import { prettyId } from './assessment';

const TAB_LABEL = { gate: 'doctorUi.auditGate', answers: 'doctorUi.auditAnswers', snapshots: 'doctorUi.auditSnapshots', views: 'doctorUi.auditViews' } as const;
const stamp = (iso: string) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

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
  useEffect(() => {
    if (!api || !id) return;
    let active = true;
    api.audit(id)
      .then((audit) => { if (active) setState({ audit }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : translate('serverUi.auditError') }); });
    return () => { active = false; };
  }, [api, id]);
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
  const verdictLabel = (v: string) => t(v === 'RED_FLAG' ? 'serverUi.chipUrgent' : v === 'CLARIFY' ? 'serverUi.chipNotSure' : 'serverUi.chipSafe');
  const actionLabel = (action: string) => {
    const keys: Record<string, string> = { viewed_doctor_report: 'actionReport', viewed_audit: 'actionAudit', viewed_thread: 'actionThread', took_case: 'actionTake', acknowledged_case: 'actionAcknowledge', replied_to_sent_case: 'actionReply', followed_up_sent_case: 'actionFollowUp', regenerated_draft: 'actionDraft', edited_draft: 'actionEdit', approved_reply: 'actionApprove' };
    return t(`doctorAudit.${keys[action] ?? 'actionOther'}` as 'doctorAudit.actionOther');
  };
  return (
    <Screen title={t('serverUi.auditTrail')} roleLabel={t('serverUi.roleDoctorChip')} onBack={() => router.back()}>
      <AppText variant="secondary" color={colors.muted}>{t('serverUi.auditIntro', { id })}</AppText>
      <AppText variant="secondary" color={colors.muted}>{t('serverUi.demoNote')}</AppText>
      {!a && !state.error ? <AppText accessibilityRole="alert">{t('serverUi.auditLoading')}</AppText> : null}
      <Problem text={state.error ? t('serverUi.auditUnavailable', { error: state.error }) : ''} />
      {a ? (
        <>
          {tabs.length === 0 ? <AppText color={colors.muted}>{t('doctorUi.auditNothing')}</AppText> : null}
          <View style={styles.tabs} accessibilityRole="tablist">
            {tabs.map((k) => <Chip key={k} label={t(TAB_LABEL[k])} selected={shown === k} onPress={() => setTab(k)} />)}
          </View>
          {shown === 'gate' ? a.gateRuns.map((r) => (
            <GlassCard key={r.id} airy>
              <AppText variant="bodyStrong">{`${stamp(r.ts)} · ${verdictLabel(r.verdict)}`}</AppText>
              {r.firedRules.length === 0 ? <AppText variant="secondary">{t('doctorReport.noRules')}</AppText> : null}
              {r.firedRules.map((f) => (
                <View key={f.ruleId}>
                  <AppText>{f.ruleId === 'INPUT_INVALID' ? t('doctorUi.ruleInvalid') : f.reason}</AppText>
                </View>
              ))}
            </GlassCard>
          )) : null}
          {shown === 'answers' ? a.answerHistory.map((entry) => {
            const wording = bank?.questions.find((q) => q.questionId === entry.questionId)?.wording ?? t('doctorAudit.additionalAnswer');
            const change = changes.find((c) => c.seq === entry.seq);
            return <GlassCard key={entry.seq} airy>
              <AppText variant="bodyStrong">{wording}</AppText>
              <AppText>{change ? t('doctorUi.auditChange', { from: answerLabel(change.from), to: answerText(entry.answer) }) : answerText(entry.answer)}</AppText>
              <AppText variant="secondary" color={colors.muted}>{stamp(entry.receivedAt)}</AppText>
            </GlassCard>;
          }) : null}
          {shown === 'snapshots' ? snaps.map((s) => (
            <GlassCard key={s.seq} airy>
              <AppText variant="bodyStrong">{stamp(s.at)}</AppText>
              <AppText variant="secondary" color={colors.muted}>{t('doctorUi.auditSnapshotLine', { movements: s.movements, answers: s.answers, narrowing: s.narrowing })}</AppText>
            </GlassCard>
          )) : null}
          {shown === 'views' ? a.doctorActions.map((d) => (
            <GlassCard key={d.id} airy>
              <AppText variant="bodyStrong">{stamp(d.at)}</AppText>
              <AppText variant="bodyStrong">{actionLabel(d.action)}</AppText>
              {technical ? <AppText variant="secondary" color={colors.muted}>{`${d.doctorId} · ${d.action}`}</AppText> : null}
            </GlassCard>
          )) : null}
          {shown === 'gate' || shown === 'views' ? <>
            <Pressable accessibilityRole="button" accessibilityLabel={t(technical ? 'doctorAudit.hideTechnical' : 'doctorAudit.showTechnical')}
              accessibilityState={{ expanded: technical }} onPress={() => setTechnical((v) => !v)}>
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
});
