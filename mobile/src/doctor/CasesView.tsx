import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CARD_STAGGER_MS, enterDown, SkeletonLines } from '../ui/motion';
import { AppText } from '../components/AppText';
import { loadCases } from '../server/cases';
import type { Cases } from '../server/cases';
import { DoctorRequired, useDoctorApi } from '../server/doctorAccess';
import { Problem } from '../server/ServerScreen';
import { useT } from '../store/settings';
import { RetryBanner } from '../ui/feedback';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { CaseCard } from './CaseCard';
import { DoctorPage, openCase } from './DoctorPage';

/** Loads the doctor's cases (the server's order: urgent first) and lets a pull refresh them. Nothing is requested without a server-confirmed doctor. */
export function useCases() {
  const doctor = useDoctorApi();
  const api = doctor?.api;
  const [state, setState] = useState<{ cases?: Cases; error?: string; loading: boolean }>({ loading: true });
  const ticket = useRef(0);
  const load = useCallback(async () => {
    if (!api) return;
    const mine = ++ticket.current;
    setState((s) => ({ ...s, loading: true }));
    try {
      const cases = await loadCases(api);
      if (mine === ticket.current) setState({ cases, loading: false });
    } catch (e) {
      if (mine === ticket.current) setState({ error: e instanceof Error ? e.message : '', loading: false });
    }
  }, [api]);
  useEffect(() => { const tk = ticket; void Promise.resolve().then(load); return () => { tk.current++; }; }, [load]);
  return { ...state, reload: load, enabled: !!api };
}

/** The Cases tab: a card per case, urgent first, pull to refresh, an empty state. */
export function CasesView() {
  const t = useT();
  const { colors } = useTheme();
  const { cases, error, loading, reload, enabled } = useCases();
  const reduceMotion = useReducedMotion();
  if (!enabled) return <DoctorRequired title={t('doctorUi.casesTitle')} />;
  const rows = cases?.rows;
  return (
    <DoctorPage title={t('doctorUi.casesTitle')} refreshing={loading && !!rows} onRefresh={() => void reload()}>
      {loading && !rows && !error ? (
        <GlassCard><SkeletonLines /><AppText accessibilityRole="alert" color={colors.muted}>{t('serverUi.casesLoading')}</AppText></GlassCard>
      ) : null}
      {/* a failed load is amber with a Retry that runs the same explicit reload (never an automatic one) */}
      {error !== undefined ? <RetryBanner message={t('serverUi.casesUnavailable', { error })} busy={loading} onRetry={() => void reload()} /> : null}
      {rows && rows.length > 0 && rows.every((r) => r.verdict === null) ? <Problem text={t('serverUi.casesAllFailed')} /> : null}
      {cases && cases.total > cases.rows.length ? <Problem text={t('serverUi.casesIncomplete', { shown: cases.rows.length, total: cases.total })} /> : null}
      {rows && rows.length === 0 ? (
        <GlassCard airy><AppText variant="bodyStrong">{t('doctorUi.casesEmpty')}</AppText><AppText variant="secondary" color={colors.muted}>{t('doctorUi.casesEmptyBody')}</AppText></GlassCard>
      ) : null}
      <View style={{ gap: 12 }}>
        {/* the server's order (urgent first), revealed one after another */}
        {rows?.map((r, i) => (
          <Animated.View key={r.id} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)}>
            <CaseCard row={r} onPress={() => openCase(r.id, r.patientName)} />
          </Animated.View>
        ))}
      </View>
    </DoctorPage>
  );
}
