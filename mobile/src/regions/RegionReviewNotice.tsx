import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';
import { needsReviewNotice } from './registry';

/**
 * "Draft, awaiting clinician review" for an enabled region whose content has not been reviewed (registry `reviewStatus`).
 * Renders nothing for the shoulder-only demo today (the shoulder is also 'draft' and says so), for a reviewed region, and for an
 * unknown or disabled id (those are sent to the stop screen instead). Colours come from the theme; red is not used.
 */
export function RegionReviewNotice({ regionId }: { regionId: string | null | undefined }) {
  const t = useT();
  const { colors } = useTheme();
  if (!needsReviewNotice(regionId)) return null;
  return (
    <View style={[styles.box, { backgroundColor: colors.controlFill }]} accessibilityRole="alert">
      <Text style={[font.caption, { color: colors.caution }]}>{t('regionReview.notice')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 } });
