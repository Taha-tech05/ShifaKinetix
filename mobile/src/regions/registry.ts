// Region registry (UI layer): which body regions the app may take through the safety flow.
//
// This is a demo (not for real patients), so a region is enabled once its flow is wired: its own red-flag bank judges it, and it has
// narrowing questions and muscles. Doctor review is NOT required to show a region in the demo; `reviewStatus` stays 'draft' until a
// named clinician has really reviewed it, and an enabled draft region shows the "draft, awaiting clinician review" line.
// All 13 regions are enabled. The flag stays so that a region can be switched off again, and so that an unknown id fails closed: a
// disabled region never reaches narrowing, the movements, the AI chat or a SAFE-only screen (regions/guard.ts, flow/SafeGuard.tsx).
// Guided movements exist only for the shoulder, knee, ankle and lower back (movement/regionMovements.ts); the other regions never ask
// the patient to perform one.
//
import type { TKey } from '../i18n';

export type RegionKey =
  | 'shoulder' | 'knee' | 'lumbar' | 'ankle' | 'neck' | 'hip' | 'elbow'
  | 'wrist' | 'chest' | 'abdomen' | 'calf' | 'forearm' | 'head';

export type ReviewStatus = 'draft' | 'reviewed';

export interface RegionEntry {
  /** True for paired regions whose ids end in _left or _right ("shoulder_left"); false for midline regions ("neck"). The id must match. */
  sided: boolean;
  /** True when the region's flow is wired. Fail closed: anything else is false. */
  enabled: boolean;
  /** 'draft' until a named clinician has reviewed the region's content. An enabled region with 'draft' shows the review line. */
  reviewStatus: ReviewStatus;
  /** Short name used inside sentences, e.g. "the demo covers {{regions}} only". Only set for regions that can be enabled today. */
  nameKey?: TKey;
}

export const REGIONS: Record<RegionKey, RegionEntry> = {
  shoulder: { sided: true, enabled: true, reviewStatus: 'draft', nameKey: 'regionNames.shoulder' },
  knee: { sided: true, enabled: true, reviewStatus: 'draft' },
  lumbar: { sided: false, enabled: true, reviewStatus: 'draft' },
  ankle: { sided: true, enabled: true, reviewStatus: 'draft' },
  neck: { sided: false, enabled: true, reviewStatus: 'draft' },
  hip: { sided: true, enabled: true, reviewStatus: 'draft' },
  elbow: { sided: true, enabled: true, reviewStatus: 'draft' },
  wrist: { sided: true, enabled: true, reviewStatus: 'draft' },
  chest: { sided: false, enabled: true, reviewStatus: 'draft' },
  abdomen: { sided: false, enabled: true, reviewStatus: 'draft' },
  calf: { sided: true, enabled: true, reviewStatus: 'draft' },
  forearm: { sided: true, enabled: true, reviewStatus: 'draft' },
  head: { sided: false, enabled: true, reviewStatus: 'draft' },
};

export const REGION_KEYS = Object.keys(REGIONS) as RegionKey[];

/**
 * The region of a flow that has no spot chosen yet: the first region, as before the others existed (the legacy shoulder-only flow).
 * Generic screens use this name instead of writing a region in a string. A spot that IS chosen never falls back to it.
 */
export const LEGACY_FLOW_REGION: RegionKey = 'shoulder';

/** Where a disabled region is sent. A neutral stop screen: not a gate verdict. */
export const REGION_UNAVAILABLE_ROUTE = '/report/region-unavailable';

const SIDES = new Set(['left', 'right']);

/** "shoulder_left" -> "shoulder", "neck" -> "neck". Null for anything that is not a known region id (typo, empty, null). */
export function regionKeyOf(regionId: string | null | undefined): RegionKey | null {
  if (typeof regionId !== 'string' || regionId === '') return null;
  const cut = regionId.lastIndexOf('_');
  const hasSide = cut > 0 && SIDES.has(regionId.slice(cut + 1));
  const base = hasSide ? regionId.slice(0, cut) : regionId;
  if (!Object.prototype.hasOwnProperty.call(REGIONS, base)) return null;
  // a paired region needs its side ("shoulder" alone is not an id), a midline region must not have one ("neck_left" is not an id)
  return REGIONS[base as RegionKey].sided === hasSide ? (base as RegionKey) : null;
}

/** Fail closed: unknown, null or empty ids are NOT enabled. */
export function isRegionEnabled(regionId: string | null | undefined): boolean {
  const key = regionKeyOf(regionId);
  return key !== null && REGIONS[key].enabled === true;
}

/** True when a region that is enabled has not been reviewed: the flow screens show "draft, awaiting clinician review". Unknown ids: false (they are blocked anyway). */
export function needsReviewNotice(regionId: string | null | undefined): boolean {
  const key = regionKeyOf(regionId);
  return key !== null && REGIONS[key].enabled === true && REGIONS[key].reviewStatus !== 'reviewed';
}

export function enabledRegionKeys(): RegionKey[] {
  return REGION_KEYS.filter((k) => REGIONS[k].enabled === true);
}

/** The side-level region id of a region key, e.g. ("shoulder", "left") -> "shoulder_left". */
export function regionIdFor(key: RegionKey, side: 'left' | 'right'): string {
  return `${key}_${side}`;
}
