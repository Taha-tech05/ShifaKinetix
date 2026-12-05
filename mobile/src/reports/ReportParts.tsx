// Small doctor-only display parts of the report (presentation only): the evidence pills of the ranked differential and the write-up
// as one card per candidate. They only re-draw what the server sent, in the server's order. Colours come from the theme: confirmed is
// the safe tint, against is the amber warning tint (never red: red is for red flags, SOS and EMERGENCY/URGENT only), unknown is neutral.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { muscleName } from '../narrowing/muscles';
import { regionKeyOf } from '../doctor/assessment';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { idLabel } from './factLabels';
import type { FactChip, FactState } from './factLabels';
import { parseMuscleNote } from './writeUpNote';
import type { NoteCandidate, ParsedNote } from './writeUpNote';

const ICON: Record<FactState, keyof typeof Ionicons.glyphMap> = { matched: 'checkmark', contradicted: 'close', unknown: 'help' };

/** One fact as a pill: an icon and words for its state (never colour alone). */
export function FactPill({ label, state }: { label: string; state: FactState }) {
  const { colors } = useTheme();
  const t = useT();
  const look = state === 'matched' ? { bg: colors.safeTint, border: colors.safeBorder, fg: colors.safe }
    : state === 'contradicted' ? { bg: colors.cautionTint, border: colors.cautionBorder, fg: colors.caution }
    : { bg: colors.neutral, border: colors.line, fg: colors.muted };
  const word = t(state === 'matched' ? 'doctorUi.matched' : state === 'contradicted' ? 'doctorUi.contradicted' : 'doctorUi.unknownFact');
  return (
    <View accessible accessibilityLabel={`${word}: ${label}`} style={[styles.pill, { backgroundColor: look.bg, borderColor: look.border }]}>
      <Ionicons name={ICON[state]} size={13} color={look.fg} />
      <AppText variant="secondary" color={look.fg} style={styles.pillText}>{label}</AppText>
    </View>
  );
}

/** The pills in one wrapping row, in the order given. */
export function FactPills({ chips }: { chips: { key: string; label: string; state: FactState }[] }) {
  if (chips.length === 0) return null;
  return <View style={styles.row}>{chips.map((c) => <FactPill key={c.key} label={c.label} state={c.state} />)}</View>;
}

/** The chips of a differential item, keyed by their state and raw fact. */
export const pillsOf = (chips: FactChip[]) => chips.map((c) => ({ key: `${c.state}:${c.raw}`, label: c.label, state: c.state }));

function CandidateCard({ c, basis, region }: { c: NoteCandidate; basis: ParsedNote['basis']; region?: string | null }) {
  const { colors } = useTheme();
  const t = useT();
  const name = muscleName(c.muscleId, regionKeyOf(region ?? undefined));
  const shown = name === c.muscleId ? idLabel(c.muscleId, region) : name;
  const primary = c.status === 'primary';
  const why = t(primary
    ? (basis === 'questions' ? 'doctorFixes.whyPrimaryQuestions' : 'doctorFixes.whyPrimaryMovements')
    : (basis === 'questions' ? 'doctorFixes.whyTiedQuestions' : 'doctorFixes.whyTiedMovements'));
  const pills = [
    ...c.matched.map((id) => ({ key: `m:${id}`, label: idLabel(id, region), state: 'matched' as const })),
    ...c.unmatched.map((id) => ({ key: `c:${id}`, label: idLabel(id, region), state: 'contradicted' as const })),
    ...c.unknown.map((id) => ({ key: `u:${id}`, label: idLabel(id, region), state: 'unknown' as const })),
  ];
  return (
    <View style={[styles.card, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      <View style={styles.head}>
        <AppText variant="bodyStrong" style={styles.grow}>{shown}</AppText>
        <View style={[styles.status, primary ? { backgroundColor: colors.accentTint, borderColor: colors.accent } : { backgroundColor: colors.neutral, borderColor: colors.lineStrong }]}>
          <AppText variant="secondary" color={primary ? colors.accentText : colors.text} style={styles.pillText}>{t(primary ? 'doctorFixes.primary' : 'doctorFixes.tied')}</AppText>
        </View>
      </View>
      <AppText variant="secondary" color={colors.text}>{why}</AppText>
      {c.close ? <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.closeCount', { total: c.close.total, shown: c.close.shown })}</AppText> : null}
      {c.locationFits ? <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.locationFits', { where: c.locationFits })}</AppText> : null}
      {c.confidence !== null ? <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.matchScore', { value: c.confidence })}</AppText> : null}
      <FactPills chips={pills} />
    </View>
  );
}

/**
 * The write-up's muscle note: one card per candidate in the server's order, or the original text when it is not in the server's
 * code-built form (for example a note an AI wrote).
 */
export function WriteUpNote({ note, region }: { note: string; region?: string | null }) {
  const { colors } = useTheme();
  const t = useT();
  const parsed = parseMuscleNote(note);
  if (!parsed) return <AppText>{note}</AppText>;
  if (parsed.candidates.length === 0) return <AppText color={colors.muted}>{t('doctorFixes.noMuscle')}</AppText>;
  return <View style={styles.list}>{parsed.candidates.map((c) => <CandidateCard key={c.muscleId} c={c} basis={parsed.basis} region={region} />)}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, maxWidth: '100%' },
  pillText: { fontWeight: '700', flexShrink: 1 },
  list: { gap: 10 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grow: { flex: 1 },
  status: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
});
