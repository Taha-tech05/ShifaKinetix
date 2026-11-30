import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/AppText';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { loadCases } from '../../../server/cases';
import type { Cases } from '../../../server/cases';
import { DoctorRequired, useDoctorApi } from '../../../server/doctorAccess';
import { useServer } from '../../../server/connection';
// outside the hook, so a language change does not load the screen's data again
import { t as translate } from '../../../i18n';
import { useT } from '../../../store/settings';
import type { TKey } from '../../../i18n';
import { Problem, ServerScreen } from '../../../server/ServerScreen';
import { radius, spacing } from '../../../theme';
import { useMemo } from 'react';
import { useTheme } from '../../../ui/ThemeProvider';
import type { Palette } from '../../../ui/theme';

const chips = (colors: Palette) => ({
  RED_FLAG: { text: 'serverUi.chipUrgent' as TKey, color: colors.danger },
  CLARIFY: { text: 'serverUi.chipNotSure' as TKey, color: colors.caution },
  SAFE: { text: 'serverUi.chipSafe' as TKey, color: colors.safe },
  NONE: { text: 'serverUi.chipNone' as TKey, color: colors.caution },
});

/** Two letters for the round avatar of a case. */
const initials = (label: string) => label.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Latest cases, urgent first, each judged by the server's gate. Tap one to open its doctor report. */
export default function DoctorCases() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const doctor = useDoctorApi();
  const t = useT();
  const setLookupId = useServer((s) => s.setLookupId);
  const [state, setState] = useState<{ cases?: Cases; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  const api = doctor?.api;

  useEffect(() => {
    if (!api) return;
    let active = true;
    loadCases(api)
      .then((cases) => { if (active) setState({ cases }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : translate('serverUi.casesError') }); });
    return () => { active = false; };
  }, [api, attempt]);

  if (!doctor) return <DoctorRequired title={t('serverUi.latestCases')} />;
  const rows = state.cases?.rows;
  const everyCaseFailed = rows !== undefined && rows.length > 0 && rows.every((r) => r.verdict === null);
  return (
    <ServerScreen title={t('serverUi.latestCases')}>
      <AppText variant="secondary" color={colors.muted}>
        {t('serverUi.casesIntro', { id: doctor.identity.id })}
      </AppText>
      {!rows && !state.error ? <AppText accessibilityRole="alert">{t('serverUi.casesLoading')}</AppText> : null}
      <Problem text={state.error ? t('serverUi.casesUnavailable', { error: state.error }) : ''} />
      {everyCaseFailed ? (
        <Problem text={t('serverUi.casesAllFailed')} />
      ) : null}
      {rows?.length === 0 ? <AppText>{t('serverUi.casesNone')}</AppText> : null}
      {state.cases && state.cases.total > state.cases.rows.length ? (
        <Problem text={t('serverUi.casesIncomplete', { shown: state.cases.rows.length, total: state.cases.total })} />
      ) : null}
      {rows?.map((c) => {
        const chip = chips(colors)[c.verdict ?? 'NONE'];
        return (
          <Card row key={c.id} accessibilityLabel={`${t(chip.text)}: ${c.label}`} onPress={() => { setLookupId(c.id); router.push('/server/doctor/report' as never); }}>
            <View style={[styles.avatar, { backgroundColor: colors.accentFill }]}>
              <AppText variant="bodyStrong" color={colors.onAccent}>{initials(c.label)}</AppText>
            </View>
            <View style={styles.col}>
              <AppText variant="bodyStrong" color={colors.text}>{c.label}</AppText>
              <AppText variant="secondary" color={colors.muted}>{c.id}</AppText>
              <AppText variant="secondary" color={colors.muted}>{`${c.createdAt.slice(0, 16).replace('T', ' ')} UTC`}</AppText>
              {c.waiting ? <AppText variant="secondary" color={colors.text}>{t('serverUi.waiting')}</AppText> : null}
              <View style={styles.row}>
                <AppText variant="bodyStrong" color={chip.color}>{t(chip.text)}</AppText>
                <AppText variant="secondary" color={colors.muted}>{t('serverUi.openReport')}</AppText>
              </View>
            </View>
            <View style={[styles.go, { backgroundColor: colors.accentFill }]}>
              <Ionicons name="arrow-forward" size={18} color={colors.onAccent} />
            </View>
          </Card>
        );
      })}
      <Button label={t('serverUi.refresh')} variant="outline" onPress={() => { setState({}); setAttempt((n) => n + 1); }} />
      <AppText variant="secondary" color={colors.muted}>
        {t('serverUi.casesFooter')}
      </AppText>
    </ServerScreen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: 0, borderRadius: radius.card, gap: spacing.md },
  col: { flex: 1, gap: 2 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  go: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
