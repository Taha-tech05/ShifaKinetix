// Region registry (UI layer): which body regions the app may take through the safety flow.
//
// A region is `enabled` only when ALL of these are true:
//   1. its red-flag question bank is complete and clinician-reviewed (the audit's problems 3 to 6 are closed),
//   2. the gate callers use that region's bank (done on develop, except item B in docs/review/region-wiring-change-request.md:
//      the sub-region check in gate/safetySession.ts, Saud),
//   3. its pain zones, movements and narrowing data exist.
// Until then the region MUST stay `enabled: false, reviewStatus: 'draft'`. A disabled region never reaches narrowing, the movements, the AI chat or a
// SAFE-only screen: the flow sends the patient to /report/region-unavailable instead (see regions/guard.ts and flow/SafeGuard.tsx).
//
// Enabling a region later is a one-line change: set its `enabled` flag to true. Do NOT flip a flag from the UI side alone.
// FLIPPING A FLAG needs BOTH: Saud's wiring (done, except item B: gate/safetySession.ts must check the sub-region against the region's own
// map, see docs/review/region-wiring-change-request.md) AND Zaid's content review. Changing the set of enabled regions (and the test
// that pins it) needs both of them as PR reviewers.
//
// `reviewStatus` is separate from `enabled`: an enabled region whose content is still 'draft' shows the "draft, awaiting clinician
// review" line on the flow screens. Only a named clinician's review may make it 'reviewed' (Zaid records that).
import type { TKey } from '../i18n';

export type RegionKey =
  | 'shoulder' | 'knee' | 'lumbar' | 'ankle' | 'neck' | 'hip' | 'elbow'
  | 'wrist' | 'chest' | 'abdomen' | 'calf' | 'forearm' | 'head';

export type ReviewStatus = 'draft' | 'reviewed';

export interface RegionEntry {
  /** True for paired regions whose ids end in _left or _right ("shoulder_left"); false for midline regions ("neck"). The id must match. */
  sided: boolean;
  /** True only when the gate is wired for this region and its red-flag bank is complete. Fail closed: anything else is false. */
  enabled: boolean;
  /** 'draft' until a named clinician has reviewed the region's content. An enabled region with 'draft' shows the review line. */
  reviewStatus: ReviewStatus;
  /** Short name used inside sentences, e.g. "the demo covers {{regions}} only". Only set for regions that can be enabled today. */
  nameKey?: TKey;
}

export const REGIONS: Record<RegionKey, RegionEntry> = {
  shoulder: { sided: true, enabled: true, reviewStatus: 'draft', nameKey: 'regionNames.shoulder' },
  knee: { sided: true, enabled: false, reviewStatus: 'draft' },
  lumbar: { sided: false, enabled: false, reviewStatus: 'draft' },
  ankle: { sided: true, enabled: false, reviewStatus: 'draft' },
  neck: { sided: false, enabled: false, reviewStatus: 'draft' },
  hip: { sided: true, enabled: false, reviewStatus: 'draft' },
  elbow: { sided: true, enabled: false, reviewStatus: 'draft' },
  wrist: { sided: true, enabled: false, reviewStatus: 'draft' },
  chest: { sided: false, enabled: false, reviewStatus: 'draft' },
  abdomen: { sided: false, enabled: false, reviewStatus: 'draft' },
  calf: { sided: true, enabled: false, reviewStatus: 'draft' },
  forearm: { sided: true, enabled: false, reviewStatus: 'draft' },
  head: { sided: false, enabled: false, reviewStatus: 'draft' },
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
