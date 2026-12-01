import { useEffect, useState } from 'react';
import { AppText } from '../../../components/AppText';
import { Card } from '../../../components/Card';
import type { AuditTrail } from '../../../reports/validation';
import { DoctorRequired, useDoctorApi } from '../../../server/doctorAccess';
import { useServer } from '../../../server/connection';
// outside the hook, so a language change does not load the screen's data again
import { t as translate } from '../../../i18n';
import { useT } from '../../../store/settings';
import { Problem, ServerScreen } from '../../../server/ServerScreen';
import { useTheme } from '../../../ui/ThemeProvider';


const shortValue = (v: unknown, unknown: string): string => {
  if (v === null || v === undefined) return unknown;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
};

/** Read-only history of one assessment: every server gate run, every answer as received, every context snapshot, every doctor view. */
export default function DoctorAudit() {
  const { colors } = useTheme();
  const doctor = useDoctorApi();
  const t = useT();
  const id = useServer((s) => s.lookupId);
  const [state, setState] = useState<{ audit?: AuditTrail; error?: string }>({});
  const api = doctor?.api;

  useEffect(() => {
    if (!api || !id) return;
    let active = true;
    api.audit(id)
      .then((audit) => { if (active) setState({ audit }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : translate('serverUi.auditError') }); });
    return () => { active = false; };
  }, [api, id]);

  if (!doctor || !id) return <DoctorRequired title={t('serverUi.auditTrail')} />;
  const a = state.audit;
  return (
    <ServerScreen title={t('serverUi.auditTrail')}>
      <AppText variant="secondary" color={colors.muted}>{t('serverUi.auditIntro', { id })}</AppText>
      {!a && !state.error ? <AppText accessibilityRole="alert">{t('serverUi.auditLoading')}</AppText> : null}
      <Problem text={state.error ? t('serverUi.auditUnavailable', { error: state.error }) : ''} />
      {a ? (
        <>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('serverUi.gateRuns', { n: a.gateRuns.length })}</AppText>
            <AppText variant="secondary" color={colors.muted}>{t('serverUi.ruleVersion', { version: a.ruleVersion })}</AppText>
            {a.gateRuns.map((r) => (
              <AppText key={r.id}>{`${r.ts} · ${r.cause} · ${r.verdict}${r.firedRules.length ? ` · ${r.firedRules.map((f) => `${f.ruleId} (${f.reason}; ${f.source})`).join('; ')}` : ''}`}</AppText>
            ))}
          </Card>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('serverUi.answersReceived', { n: a.answerHistory.length })}</AppText>
            {a.answerHistory.map((x) => (
              <AppText key={x.seq}>{`#${x.seq} ${x.receivedAt} · ${x.questionId} = ${x.answer.state === 'unknown' ? t('serverUi.unknownValue') : shortValue(x.answer.value, t('serverUi.unknownValue'))}`}</AppText>
            ))}
          </Card>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('serverUi.snapshots', { n: a.contextHistory.length })}</AppText>
            {a.contextHistory.map((x) => (
              <AppText key={x.seq}>{`#${x.seq} ${x.receivedAt} · ${shortValue(x.context.regionId, t('serverUi.unknownValue'))} · ${t('serverUi.snapshotLine', { app: Array.isArray(x.context.appAnswers) ? x.context.appAnswers.length : 0, movements: Array.isArray(x.context.movements) ? x.context.movements.length : 0 })}`}</AppText>
            ))}
          </Card>
          <Card>
            <AppText variant="bodyStrong" color={colors.text}>{t('serverUi.doctorViews', { n: a.doctorActions.length })}</AppText>
            {a.doctorActions.map((d) => <AppText key={d.id}>{`${d.at} · ${d.doctorId} · ${d.action}`}</AppText>)}
          </Card>
        </>
      ) : null}
    </ServerScreen>
  );
}
