import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { useTheme } from '../ui/ThemeProvider';
import { withAlpha } from './color';

/**
 * The top of the transcript fades out: a static gradient (no blur, nothing animated) from the sheet colour to transparent.
 * It does not take touches, so the list under it still scrolls.
 */
export function TranscriptFade({ height = 28 }: { height?: number }) {
  const { colors } = useTheme();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.sheetFallback, withAlpha(colors.sheetFallback, 0)]}
      style={[styles.fade, { height }]}
    />
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, start: 0, end: 0 },
});
