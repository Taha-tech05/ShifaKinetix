// Region and sub-region labels and the side of a region id, for EVERY region (the generic versions of shoulder.ts, which stays shoulder-only).
// Labels come from the region maps (src/regions/maps.ts), so a generic screen never names a region itself. Draft, awaiting clinician review;
// Urdu and Roman Urdu labels need a native speaker's review.
import { getLanguage, t } from '../i18n';
import { mapOf } from './maps';
import { regionKeyOf, REGIONS } from './registry';
import { regionLabel as shoulderLabel, sideOfRegion as shoulderSide } from './shoulder';
import type { Side, SubRegionId } from './types';

/** "Right knee, front of the thigh" in the current language, or null for an unknown region id or a sub-region the region does not have. */
export function regionLabel(regionId: string, subRegionId: SubRegionId): string | null {
  const key = regionKeyOf(regionId);
  if (!key) return null;
  if (key === 'shoulder') return shoulderLabel(regionId, subRegionId as never); // the shoulder keeps its existing strings
  const map = mapOf(key);
  const region = map.regions.find((r) => r.id === regionId);
  const sub = map.subRegions.find((s) => s.id === subRegionId);
  if (!region || !sub) return null;
  const lang = getLanguage();
  return t('regions.label', { region: region.labels[lang], sub: sub.labels[lang] });
}

/** The side of a region id: "knee_left" is left, "lumbar" (midline) and unknown ids are null. No guessing a side. */
export function sideOfRegion(regionId: string | null | undefined): Side | null {
  const key = regionKeyOf(regionId);
  if (key === 'shoulder') return shoulderSide(regionId);
  if (!key || !REGIONS[key].sided || typeof regionId !== 'string') return null;
  return regionId.endsWith('_left') ? 'left' : 'right';
}

/** Id used to highlight a choice in the figure and the list: region id and sub-region together. */
export function selectionKey(regionId: string, subRegionId: SubRegionId): string {
  return `${regionId}_${subRegionId}`;
}
