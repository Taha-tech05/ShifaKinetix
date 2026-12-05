// Who has a case, and the doctor's Take and Acknowledge taps (SD-4). Read-only facts from the server; the buttons appear only when the
// server says they apply. Opening this is not an Acknowledge. Nothing here changes a safety decision.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { t } from '../i18n';
import type { TKey } from '../i18n';
import type { ApiClient } from '../storage/apiClient';
import { spacing } from '../theme';
import { useTheme } from '../ui/ThemeProvider';
import { caseAssignmentApi } from './caseAssignmentApi';
import type { DoctorAssignment } from './caseAssignmentApi';
import { careError } from '../care/careError';
import { careErrorKey } from '../care/careText';
import { ApiError } from '../storage/apiClient';

export function assignmentLine(a: DoctorAssignment): TKey {
  if (a.assignedToYou) return 'doctorCase.yours';
  if (a.canTake) return 'doctorCase.offered';
  if (a.choice === 'doctor') return 'doctorCase.other';
  if (a.choice === 'any') return 'doctorCase.anyTaken';
  return 'doctorCase.unassigned';
}

export function CaseAssignment({ api, intakeId, onChanged }: { api: ApiClient; intakeId: string; onChanged?: () => void }) {
  const { colors } = useTheme();
  const [state, setState] = useState<DoctorAssignment | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TKey | null>(null);
  const ticket = useRef(0);

  const load = useCallback(async () => {
    const tk = ++ticket.current;
    try { const a = await caseAssignmentApi.get(api, intakeId); if (tk === ticket.current) setState(a); } catch { if (tk === ticket.current) setState('failed'); }
  }, [api, intakeId]);
  useEffect(() => { void Promise.resolve().then(load); return () => { ticket.current++; }; }, [load]);

  const act = async (kind: 'take' | 'acknowledge') => {
    if (busy) return;
    setBusy(true); setProblem(null);
    try { setState(await caseAssignmentApi[kind](api, intakeId)); onChanged?.(); } catch (e) {
      const code = e instanceof ApiError ? e.code : null;
      setProblem(code === 'NOT_OFFERED' ? 'doctorCase.notOffered'
        : code === 'DOCTOR_UNAVAILABLE' ? 'doctorCase.unavailable'
          : code === 'ALREADY_TAKEN' || code === 'ASSIGNED_TO_ANOTHER_DOCTOR' ? 'doctorCase.alreadyTaken'
            : careError(e).kind === 'network' ? careErrorKey(careError(e)) : 'doctorCase.actionFailed');
      void load();
    }
    setBusy(false);
  };

  if (state === null) return null;
  if (state === 'failed') return <AppText variant="secondary" color={colors.muted}>{t('doctorCase.failed')}</AppText>;
  return (
    <Card>
      <View style={styles.col}>
        <AppText variant="bodyStrong" color={colors.text}>{t('doctorCase.title')}</AppText>
        <AppText color={colors.text}>{t(assignmentLine(state))}</AppText>
        {state.openToAll ? <AppText accessibilityRole="alert" color={colors.danger}>{t('doctorCase.openToAll')}</AppText> : null}
        {state.acknowledgedAt ? <AppText variant="secondary" color={colors.muted}>{t('doctorCase.acknowledged')}</AppText> : null}
        {state.canTake ? <Button label={t(busy ? 'care.sending' : 'doctorCase.take')} disabled={busy} onPress={() => { void act('take'); }} /> : null}
        {state.canAcknowledge ? (
          <>
            <AppText variant="secondary" color={colors.muted}>{t('doctorCase.ackNote')}</AppText>
            <Button label={t(busy ? 'care.sending' : 'doctorCase.acknowledge')} disabled={busy} onPress={() => { void act('acknowledge'); }} />
          </>
        ) : null}
        {problem ? <AppText accessibilityRole="alert" color={colors.caution}>{t(problem)}</AppText> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ col: { gap: spacing.sm } });
