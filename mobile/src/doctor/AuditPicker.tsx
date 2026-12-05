import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { listIntakes } from '../server/intakeList';
import type { IntakeSummary } from '../server/intakeList';
import { useServer } from '../server/connection';
import { DoctorRequired, useDoctorApi } from '../server/doctorAccess';
import type { TKey } from '../i18n';
import { useT } from '../store/settings';
import { RetryBanner } from '../ui/feedback';
import { GlassCard } from '../ui/GlassCard';
import { CARD_STAGGER_MS, enterDown, SkeletonLines } from '../ui/motion';
import type { Palette } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
import { DoctorPage } from './DoctorPage';
import { agoParts } from './time';
import { UrgencyEdge } from './urgencyAccent';

const VERDICT: Record<string, TKey> = { RED_FLAG: 'serverUi.chipUrgent', CLARIFY: 'serverUi.chipNotSure', SAFE: 'serverUi.chipSafe' };
/** The last recorded gate verdict as an edge and pill: red only for a red flag, amber for not sure, green for safe. */
const EDGE = { RED_FLAG: 'URGENT', CLARIFY: 'CLARIFY', SAFE: 'ROUTINE' } as const;
const pillColors = (v: string | null | undefined, c: Palette) =>
  v === 'RED_FLAG' ? { bg: c.dangerTint, fg: c.dangerDark, border: c.dangerBorder }
    : v === 'CLARIFY' ? { bg: c.cautionTint, fg: c.caution, border: c.cautionBorder }
      : v === 'SAFE' ? { bg: c.safeTint, fg: c.safe, border: c.safeBorder }
        : { bg: c.surface, fg: c.muted, border: c.line };

/** The Audit tab: first asks which case, from the recent ones. No typing of ids. The list runs no gate: a verdict shown is the last one recorded. */
export function AuditPicker() {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const t = useT();
  const doctor = useDoctorApi();
  const api = doctor?.api;
  const [state, setState] = useState<{ rows?: IntakeSummary[]; error?: string }>({});
  // Retry asks for the same list again (the doctor's own tap); nothing else changes
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!api) return;
    let active = true;
    listIntakes(api, 'doctor')
      .then((l) => { if (active) setState({ rows: l.intakes }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : '' }); });
    return () => { active = false; };
  }, [api, attempt]);
  if (!doctor) return <DoctorRequired title={t('doctorUi.auditPickTitle')} />;
  const pick = (id: string) => { useServer.getState().setLookupId(id); router.push('/server/doctor/audit' as never); };
  return (
    <DoctorPage title={t('doctorUi.auditPickTitle')}>
      <AppText color={colors.muted}>{t('doctorUi.auditPickBody')}</AppText>
      {!state.rows && !state.error ? <View accessibilityRole="alert" accessibilityLabel={t('serverUi.casesLoading')}><SkeletonLines label={t('serverUi.casesLoading')} /></View> : null}
      {state.error !== undefined ? (
        <RetryBanner message={t('serverUi.casesUnavailable', { error: state.error })} onRetry={() => { setState({}); setAttempt((n) => n + 1); }} />
      ) : null}
      {state.rows && state.rows.length === 0 ? <AppText color={colors.muted}>{t('doctorUi.casesEmpty')}</AppText> : null}
      <View style={styles.list}>
        {state.rows?.map((r, i) => {
          const ago = agoParts(r.createdAt);
          const name = r.patientName?.trim() || t('doctorUi.patient');
          const v = r.lastGateVerdict;
          const pc = pillColors(v, colors);
          return (
            <Animated.View key={r.intakeId} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)}>
              <GlassCard onPress={() => pick(r.intakeId)} accessibilityLabel={`${name}. ${t(`care.area.${r.region}` as TKey)}`} style={styles.card}>
                <UrgencyEdge urgency={v && v in EDGE ? EDGE[v as keyof typeof EDGE] : 'NONE'} />
                <AppText variant="bodyStrong">{name}</AppText>
                <View style={styles.meta}>
                  <AppText variant="secondary" color={colors.muted} style={styles.grow}>{`${t(`care.area.${r.region}` as TKey)} · ${t(ago.key, { n: ago.n })}`}</AppText>
                </View>
                <View style={[styles.pill, { backgroundColor: pc.bg, borderColor: pc.border }]}>
                  <AppText variant="secondary" color={pc.fg} style={styles.bold}>{v ? t('doctorUi.lastRecorded', { verdict: t(VERDICT[v]) }) : t('doctorUi.notChecked')}</AppText>
                </View>
              </GlassCard>
            </Animated.View>
          );
        })}
      </View>
    </DoctorPage>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: { gap: 6, paddingStart: 20, overflow: 'hidden' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  pill: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  bold: { fontWeight: '700' },
});
