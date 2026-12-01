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
import { Problem, ServerScreen } from '../../../server/ServerScreen';
import { radius, spacing } from '../../../theme';
import { useMemo } from 'react';
import { useTheme } from '../../../ui/ThemeProvider';
import type { Palette } from '../../../ui/theme';

const chips = (colors: Palette) => ({
  RED_FLAG: { text: 'Urgent', color: colors.danger },
  CLARIFY: { text: 'Not sure', color: colors.caution },
  SAFE: { text: 'Safe', color: colors.safe },
  NONE: { text: 'Could not load', color: colors.caution },
} as const);

/** Two letters for the round avatar of a case. */
const initials = (label: string) => label.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Latest cases, urgent first, each judged by the server's gate. Tap one to open its doctor report. */
export default function DoctorCases() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const doctor = useDoctorApi();
  const setLookupId = useServer((s) => s.setLookupId);
  const [state, setState] = useState<{ cases?: Cases; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  const api = doctor?.api;

  useEffect(() => {
    if (!api) return;
    let active = true;
    loadCases(api)
      .then((cases) => { if (active) setState({ cases }); })
      .catch((e: unknown) => { if (active) setState({ error: e instanceof Error ? e.message : 'The cases could not be loaded.' }); });
    return () => { active = false; };
  }, [api, attempt]);

  if (!doctor) return <DoctorRequired title="Latest cases" />;
  const rows = state.cases?.rows;
  const everyCaseFailed = rows !== undefined && rows.length > 0 && rows.every((r) => r.verdict === null);
  return (
    <ServerScreen title="Latest cases">
      <AppText variant="secondary" color={colors.muted}>
        {`Signed in as ${doctor.identity.id} (doctor), confirmed by the server. Urgent cases come first. Draft, awaiting clinician review.`}
      </AppText>
      {!rows && !state.error ? <AppText accessibilityRole="alert">Loading the cases…</AppText> : null}
      <Problem text={state.error ? `Cases unavailable. ${state.error}` : ''} />
      {everyCaseFailed ? (
        <Problem text="None of the cases could be loaded from the server. This is not a result: check the connection." />
      ) : null}
      {rows?.length === 0 ? <AppText>The server has no assessments yet. For the demo cases, run python -m app.seed_cases.</AppText> : null}
      {state.cases && state.cases.total > state.cases.rows.length ? (
        <Problem text={`Showing ${state.cases.rows.length} of ${state.cases.total} assessments. Some are not in this list, and urgent ones may be among them. Do not treat it as complete. Refresh reads the list again.`} />
      ) : null}
      {rows?.map((c) => {
        const chip = chips(colors)[c.verdict ?? 'NONE'];
        return (
          <Card row key={c.id} accessibilityLabel={`${chip.text}: ${c.label}`} onPress={() => { setLookupId(c.id); router.push('/server/doctor/report' as never); }}>
            <View style={[styles.avatar, { backgroundColor: colors.accentFill }]}>
              <AppText variant="bodyStrong" color={colors.onAccent}>{initials(c.label)}</AppText>
            </View>
            <View style={styles.col}>
              <AppText variant="bodyStrong" color={colors.text}>{c.label}</AppText>
              <AppText variant="secondary" color={colors.muted}>{c.id}</AppText>
              <AppText variant="secondary" color={colors.muted}>{`${c.createdAt.slice(0, 16).replace('T', ' ')} UTC`}</AppText>
              {c.waiting ? <AppText variant="secondary" color={colors.text}>Waiting for a doctor to reply</AppText> : null}
              <View style={styles.row}>
                <AppText variant="bodyStrong" color={chip.color}>{chip.text}</AppText>
                <AppText variant="secondary" color={colors.muted}>Open report</AppText>
              </View>
            </View>
            <View style={[styles.go, { backgroundColor: colors.accentFill }]}>
              <Ionicons name="arrow-forward" size={18} color={colors.onAccent} />
            </View>
          </Card>
        );
      })}
      <Button label="Refresh" variant="outline" onPress={() => { setState({}); setAttempt((n) => n + 1); }} />
      <AppText variant="secondary" color={colors.muted}>
        Every assessment on the server, with the result of its last safety check there. Open a case for its report.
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
