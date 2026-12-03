import { useEffect, useMemo, useState } from 'react';
import { AppText } from '../../../components/AppText';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { bankFor } from '../../../gate/evaluate';
import type { AuditTrail } from '../../../reports/validation';
import { DoctorRequired, useDoctorApi } from '../../../server/doctorAccess';
import { useServer } from '../../../server/connection';
// outside the hook, so a language change does not load the screen's data again
import { t as translate } from '../../../i18n';
import { useT } from '../../../store/settings';
import { Problem, ServerScreen } from '../../../server/ServerScreen';
import { useTheme } from '../../../ui/ThemeProvider';
import { spacing } from '../../../theme';
import { StyleSheet, View } from 'react-native';
import type { TKey } from '../../../i18n';


const displayAnswer = (answer: Record<string, unknown>, unsure: string, yes: string, no: string, other: string) => {
  if (answer.state === 'unknown' || answer.value === null || answer.value === undefined) return unsure;
  const value = answer.value;
  if (value === true) return yes;
  if (value === false) return no;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['unknown', 'not sure', 'unsure'].includes(normalized)) return unsure;
    if (normalized === 'true') return yes;
    if (normalized === 'false') return no;
    return value;
  }
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value) && value.every((item) => typeof item === 'string' || typeof item === 'number')) return value.join(', ');
  return other;
};

const humanWord = (value: string) => value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const EVENT_NAMES: Record<string, TKey> = {
  gate_read: 'doctorAudit.eventReview', patient_report: 'doctorAudit.eventReport', doctor_report: 'doctorAudit.eventReport',
  answer_sync: 'doctorAudit.eventAnswer', answer_sync_retry: 'doctorAudit.eventAnswer', context_sync: 'doctorAudit.eventUpdate',
  context_sync_retry: 'doctorAudit.eventUpdate', finalize: 'doctorAudit.eventComplete',
};
const ACTION_NAMES: Record<string, TKey> = { viewed_doctor_report: 'doctorAudit.actionReport', viewed_audit: 'doctorAudit.actionAudit',
  viewed_thread: 'doctorAudit.actionThread', took_case: 'doctorAudit.actionTake', acknowledged_case: 'doctorAudit.actionAcknowledge',
  replied_to_sent_case: 'doctorAudit.actionReply', followed_up_sent_case: 'doctorAudit.actionFollowUp',
  regenerated_draft: 'doctorAudit.actionDraft', edited_draft: 'doctorAudit.actionEdit', approved_reply: 'doctorAudit.actionApprove',
};

function AuditRow({ title, detail, time }: { title: string; detail: string; time: string }) {
  const { colors } = useTheme();
  return <View style={[styles.row, { borderColor: colors.lineStrong }]}>
    <AppText variant="bodyStrong" color={colors.text}>{title}</AppText>
    {detail ? <AppText color={colors.text}>{detail}</AppText> : null}
    <AppText variant="secondary" color={colors.muted}>{time.replace('T', ' ').slice(0, 19)} UTC</AppText>
  </View>;
}

/** Read-only history of one assessment: every server gate run, every answer as received, every context snapshot, every doctor view. */
export default function DoctorAudit() {
  const { colors } = useTheme();
  const doctor = useDoctorApi();
  const t = useT();
  const id = useServer((s) => s.lookupId);
  const [state, setState] = useState<{ audit?: AuditTrail; error?: string }>({});
  const [technical, setTechnical] = useState(false);
  const api = doctor?.api;
  const a = state.audit;
  const questionById = useMemo(() => new Map((a ? bankFor(a.region)?.questions ?? [] : []).map((q) => [q.questionId, q.wording])), [a?.region]);

  useEffect(() => {
    if (!api || !id) return;
    let active = true;
    api.audit(id)
      .then((audit) => { if (active) setState({ audit }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : translate('serverUi.auditError') }); });
    return () => { active = false; };
  }, [api, id]);

  if (!doctor || !id) return <DoctorRequired title={t('serverUi.auditTrail')} />;
  return (
    <ServerScreen title={t('serverUi.auditTrail')}>
      <AppText variant="secondary" color={colors.muted}>{t('serverUi.auditIntro', { id })}</AppText>
      {!a && !state.error ? <AppText accessibilityRole="alert">{t('serverUi.auditLoading')}</AppText> : null}
      <Problem text={state.error ? t('serverUi.auditUnavailable', { error: state.error }) : ''} />
      {a ? (
        <>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorAudit.checksTitle', { n: a.gateRuns.length })}</AppText>
            {a.gateRuns.length ? a.gateRuns.map((r) => (
              <AuditRow key={r.id} title={`${t(EVENT_NAMES[r.cause] ?? 'doctorAudit.eventCheck')} · ${t(r.verdict === 'RED_FLAG' ? 'serverUi.chipUrgent' : r.verdict === 'CLARIFY' ? 'serverUi.chipNotSure' : 'serverUi.chipSafe')}`}
                detail={r.firedRules.length ? r.firedRules.map((f) => f.reason).join(' ') : t('doctorAudit.noRules')}
                time={r.ts} />
            )) : <AppText color={colors.muted}>{t('doctorAudit.emptyChecks')}</AppText>}
          </Card>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorAudit.answersTitle', { n: a.answerHistory.length })}</AppText>
            {a.answerHistory.length ? a.answerHistory.map((x) => (
              <AuditRow key={x.seq} title={questionById.get(x.questionId) ?? t('doctorAudit.questionNumber', { n: x.seq })}
                detail={displayAnswer(x.answer, t('doctorAudit.notSure'), t('doctorAudit.yes'), t('doctorAudit.no'), t('doctorAudit.recorded'))}
                time={x.receivedAt} />
            )) : <AppText color={colors.muted}>{t('doctorAudit.emptyAnswers')}</AppText>}
          </Card>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorAudit.updatesTitle', { n: a.contextHistory.length })}</AppText>
            {a.contextHistory.map((x) => (
              <AuditRow key={x.seq} title={humanWord(String(x.context.regionId ?? a.region ?? t('doctorAudit.areaUnknown')))}
                detail={t('doctorAudit.updateSummary', { answers: Array.isArray(x.context.appAnswers) ? x.context.appAnswers.length : 0, movements: Array.isArray(x.context.movements) ? x.context.movements.length : 0 })}
                time={x.receivedAt} />
            ))}
          </Card>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorAudit.activityTitle', { n: a.doctorActions.length })}</AppText>
            {a.doctorActions.map((d) => <AuditRow key={d.id} title={t(ACTION_NAMES[d.action] ?? 'doctorAudit.actionOther')} detail="" time={d.at} />)}
          </Card>
          <Button variant="outline" label={t(technical ? 'doctorAudit.hideTechnical' : 'doctorAudit.showTechnical')} onPress={() => setTechnical((v) => !v)} />
          {technical ? <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorAudit.technicalTitle')}</AppText>
            <AppText variant="secondary" color={colors.muted}>{t('serverUi.ruleVersion', { version: a.ruleVersion })}</AppText>
            {a.answerHistory.map((x) => <AppText key={`a${x.seq}`} variant="secondary" color={colors.muted}>{`${x.questionId} · ${x.contentVersion} · ${x.idempotencyKey}`}</AppText>)}
            {a.gateRuns.flatMap((r) => r.firedRules.map((f, i) => <AppText key={`${r.id}-${i}`} variant="secondary" color={colors.muted}>{`${f.ruleId} · ${f.source}`}</AppText>))}
          </Card> : null}
        </>
      ) : null}
    </ServerScreen>
  );
}

const styles = StyleSheet.create({ row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, marginTop: spacing.sm, gap: spacing.xs } });
