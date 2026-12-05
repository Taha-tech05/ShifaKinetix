// The left-edge urgency accent of a doctor card (presentation only). Red only for Emergency, Urgent and an escalated (red-flag)
// conversation; Soon and Clarify amber; Routine the safe colour; anything else a neutral line. Always paired with a text badge.
import { StyleSheet, View } from 'react-native';
import type { Palette } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
import type { CareKey } from './careLevel';

export function accentColor(key: CareKey | 'ESCALATED' | 'ACTIVE', c: Palette): string {
  switch (key) {
    case 'EMERGENCY':
    case 'URGENT':
    case 'ESCALATED': return c.danger;
    case 'SOON':
    case 'CLARIFY': return c.cautionBase;
    case 'ROUTINE': return c.safeBase;
    case 'ACTIVE': return c.accent;
    default: return c.lineStrong;
  }
}

/** A thin bar on the leading edge (start side, so it follows RTL). Decorative: the badge carries the meaning. */
export function UrgencyEdge({ urgency }: { urgency: CareKey | 'ESCALATED' | 'ACTIVE' }) {
  const { colors } = useTheme();
  return <View testID="urgency-edge" importantForAccessibility="no" pointerEvents="none" style={[styles.edge, { backgroundColor: accentColor(urgency, colors) }]} />;
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', start: 0, top: 14, bottom: 14, width: 4, borderTopEndRadius: 3, borderBottomEndRadius: 3 },
});
