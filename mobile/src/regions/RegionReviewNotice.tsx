import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';
import { needsReviewNotice } from './registry';

/**
 * "Draft, awaiting clinician review" for an enabled region whose content has not been reviewed (registry `reviewStatus`).
 * Renders nothing for a reviewed region and for an unknown or disabled id (those are sent to the stop screen instead).
 * Colours come from the theme; red is not used.
 * `inline`: a one-line caption with a small icon and no box, for the chat sheet's header, where it never covers the 3D body or a control.
 */
export function RegionReviewNotice({ regionId, inline = false }: { regionId: string | null | undefined; inline?: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  if (!needsReviewNotice(regionId)) return null;
  if (inline) {
    return (
      <View style={styles.inline} accessible accessibilityRole="text" accessibilityLabel={t('regionReview.notice')} testID="region-review-inline">
        <Ionicons name="document-text-outline" size={14} color={colors.caution} />
        <Text style={[font.caption, styles.small, { color: colors.caution }]} numberOfLines={2}>
          {t('regionReview.notice')}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.box, { backgroundColor: colors.controlFill }]} accessibilityRole="alert">
      <Text style={[font.caption, { color: colors.caution }]}>{t('regionReview.notice')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingBottom: 6 },
  small: { flexShrink: 1, fontSize: 12, lineHeight: 16 },
});
