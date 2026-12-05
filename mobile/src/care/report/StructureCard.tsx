// One structure (or structure type) that may be involved, as its own rounded card (redesign, Taha 2026-12-05).
// Name, a dot in the colour the 3D body tints it with, the qualitative level word and its three-segment meter, and the existing
// plain-language "why" lines. Never a condition, a number or a percent: the level is the band word only.
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../../components/AppText';
import type { Band } from '../../narrowing/config';
import { useT } from '../../store/settings';
import { radius } from '../../theme';
import { CARD_STAGGER_MS, enterDown } from '../../ui/motion';
import { useTheme } from '../../ui/ThemeProvider';
import { LevelMeter } from './LevelMeter';

/** The same strength mix the 3D body uses to tint a structure of this level (components/body3d/Body3D.tsx). */
const DOT_MIX: Record<Band, number> = { higher: 1, moderate: 0.6, low: 0.3 };

export function useLevelWord() {
  const t = useT();
  return (b: Band) => (b === 'higher' ? t('scene.levelHigh') : b === 'moderate' ? t('scene.levelMedium') : t('scene.levelLow'));
}

export function StructureCard({ name, level, lines, index = 0, testID = 'structure-card' }: { name: string; level?: Band; lines: string[]; index?: number; testID?: string }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const word = useLevelWord();
  return (
    <Animated.View testID={testID} entering={enterDown(reduceMotion, index, CARD_STAGGER_MS)} style={[styles.card, { backgroundColor: colors.cardFill, borderColor: colors.line }]}>
      <View style={styles.head}>
        <View importantForAccessibility="no" style={[styles.dot, { backgroundColor: colors.accent, opacity: level ? DOT_MIX[level] : 1, borderColor: colors.accent }]} />
        <AppText variant="bodyStrong" color={colors.text} style={styles.name}>
          {name}
        </AppText>
        {level ? (
          <View style={[styles.badge, { backgroundColor: colors.accentTint }]}>
            <AppText variant="secondary" color={colors.accentText} style={styles.bold}>
              {word(level)}
            </AppText>
          </View>
        ) : null}
      </View>
      {level ? <LevelMeter level={level} label={word(level)} delayIndex={index} /> : null}
      {lines.map((l) => (
        <AppText key={l} variant="secondary" color={colors.text}>
          {l}
        </AppText>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, padding: 14, borderRadius: radius.lg, borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  name: { flexShrink: 1, flexGrow: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  bold: { fontWeight: '700' },
});
