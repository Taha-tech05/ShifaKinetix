import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { approximatePointFor } from '../regions/subregion';
import { enabledRegionKeys, regionKeyOf } from '../regions/registry';
import { mapOf } from '../regions/maps';
import { regionLabel, selectionKey } from '../regions/labels';
import { SHOULDER_REGIONS } from '../regions/shoulder';
import { getLanguage } from '../i18n';
import type { BodyLayer, BodySelection, BodySex, SubRegionId } from '../regions/types';
import { useSession } from '../store/session';
import { useT } from '../store/settings';
import { MIN_TAP, radius, shadows, spacing } from '../theme';
import { AppText } from './AppText';
import { useMemo } from 'react';
import { useTheme } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';

export interface BodyPickerProps {
  highlightedIds?: string[];
  layer?: BodyLayer;
  onSelect: (selection: BodySelection) => void;
}

/** Selection from the list: no real hit point or structure, so the point is approximate. A midline region has no side. */
export function fallbackSelection(regionId: string, subRegionId: SubRegionId, layer: BodyLayer = 'muscle', sex: BodySex = 'male'): BodySelection | null {
  const point = approximatePointFor(regionId, subRegionId, sex);
  return point ? { regionId, subRegionId, point, hitStructure: null, layer } : null;
}

export interface PickerChoice {
  regionId: string;
  subRegionId: SubRegionId;
}

/** Every place that can be chosen: each enabled region, each side, each area of its map that holds at least one structure. */
export function pickerChoices(): PickerChoice[] {
  return enabledRegionKeys().flatMap((key) => {
    if (key === 'shoulder') return SHOULDER_REGIONS.map((r) => ({ regionId: r.regionId, subRegionId: r.subRegionId }));
    const map = mapOf(key);
    return map.regions.flatMap((region) => map.subRegions
      .filter((sub) => (region.subRegions[sub.id]?.length ?? 0) > 0)
      .map((sub) => ({ regionId: region.id, subRegionId: sub.id })));
  });
}

/**
 * The plain list of body places, grouped by body area. Used when the 3D body is not available. Returns the same selection shape as the
 * 3D body, without a hit structure. One area is open at a time, so the list stays short.
 */
export function BodyPicker({ highlightedIds = [], layer = 'muscle', onSelect }: BodyPickerProps) {
  const sex = useSession((s) => s.sex) ?? 'male';
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const all = useMemo(() => pickerChoices(), []);
  const [open, setOpen] = useState<string | null>(null);
  const lang = getLanguage();
  // the areas, in the order of the registry: one entry per side-level region id
  const areas = [...new Set(all.map((c) => c.regionId))].map((regionId) => {
    const key = regionKeyOf(regionId)!;
    const name = key === 'shoulder'
      ? t(regionId === 'shoulder_left' ? 'regions.shoulder_left' : 'regions.shoulder_right')
      : mapOf(key).regions.find((r) => r.id === regionId)!.labels[lang];
    return { regionId, name };
  });
  const row = (id: string, label: string, selected: boolean, expanded: boolean | undefined, onPress: () => void) => (
    <Pressable
      key={id}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, expanded }}
      onPress={onPress}
      style={[styles.row, selected && styles.highlighted]}
    >
      <AppText variant="bodyStrong" color={colors.text} style={styles.label}>{label}</AppText>
      <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={20} color={colors.muted} />
    </Pressable>
  );
  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.list}>
        {areas.map((area) => (
          <View key={area.regionId} style={styles.list}>
            {row(area.regionId, area.name, false, open === area.regionId, () => setOpen((o) => (o === area.regionId ? null : area.regionId)))}
            {open === area.regionId
              ? all.filter((c) => c.regionId === area.regionId).map((c) => {
                const label = regionLabel(c.regionId, c.subRegionId) ?? c.subRegionId;
                const key = selectionKey(c.regionId, c.subRegionId);
                return row(key, label, highlightedIds.includes(key), undefined, () => {
                  const selection = fallbackSelection(c.regionId, c.subRegionId, layer, sex);
                  if (selection) onSelect(selection);
                });
              })
              : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  fill: { flex: 1, gap: spacing.xs },
  list: { gap: spacing.sm, paddingBottom: spacing.md },
  row: {
    minHeight: MIN_TAP + 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.surface,
    ...shadows.card,
  },
  highlighted: { borderColor: colors.accentFill, backgroundColor: colors.accentTint },
  label: { flex: 1 },
});
