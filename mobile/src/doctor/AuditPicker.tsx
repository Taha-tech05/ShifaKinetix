import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '../components/AppText';
import { listIntakes } from '../server/intakeList';
import type { IntakeSummary } from '../server/intakeList';
import { useServer } from '../server/connection';
import { DoctorRequired, useDoctorApi } from '../server/doctorAccess';
import { Problem } from '../server/ServerScreen';
import type { TKey } from '../i18n';
import { useT } from '../store/settings';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { DoctorPage } from './DoctorPage';
import { agoParts } from './time';

const VERDICT: Record<string, TKey> = { RED_FLAG: 'serverUi.chipUrgent', CLARIFY: 'serverUi.chipNotSure', SAFE: 'serverUi.chipSafe' };

/** The Audit tab: first asks which case, from the recent ones. No typing of ids. The list runs no gate: a verdict shown is the last one recorded. */
export function AuditPicker() {
  const { colors } = useTheme();
  const t = useT();
  const doctor = useDoctorApi();
  const api = doctor?.api;
  const [state, setState] = useState<{ rows?: IntakeSummary[]; error?: string }>({});
  useEffect(() => {
    if (!api) return;
    let active = true;
    listIntakes(api, 'doctor')
      .then((l) => { if (active) setState({ rows: l.intakes }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : '' }); });
    return () => { active = false; };
  }, [api]);
  if (!doctor) return <DoctorRequired title={t('doctorUi.auditPickTitle')} />;
  const pick = (id: string) => { useServer.getState().setLookupId(id); router.push('/server/doctor/audit' as never); };
  return (
    <DoctorPage title={t('doctorUi.auditPickTitle')}>
      <AppText color={colors.muted}>{t('doctorUi.auditPickBody')}</AppText>
      {!state.rows && !state.error ? <AppText accessibilityRole="alert" color={colors.muted}>{t('serverUi.casesLoading')}</AppText> : null}
      <Problem text={state.error !== undefined ? t('serverUi.casesUnavailable', { error: state.error }) : ''} />
      {state.rows && state.rows.length === 0 ? <AppText color={colors.muted}>{t('doctorUi.casesEmpty')}</AppText> : null}
      <View style={{ gap: 10 }}>
        {state.rows?.map((r) => {
          const ago = agoParts(r.createdAt);
          const name = r.patientName?.trim() || t('doctorUi.patient');
          return (
            <GlassCard key={r.intakeId} airy onPress={() => pick(r.intakeId)} accessibilityLabel={`${name}. ${t(`care.area.${r.region}` as TKey)}`}>
              <AppText variant="bodyStrong">{name}</AppText>
              <AppText variant="secondary" color={colors.muted}>{`${t(`care.area.${r.region}` as TKey)} · ${t(ago.key, { n: ago.n })}`}</AppText>
              <AppText variant="secondary" color={colors.text}>{r.lastGateVerdict ? t('doctorUi.lastRecorded', { verdict: t(VERDICT[r.lastGateVerdict]) }) : t('doctorUi.notChecked')}</AppText>
            </GlassCard>
          );
        })}
      </View>
    </DoctorPage>
  );
}
