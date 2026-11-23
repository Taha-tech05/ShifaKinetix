// Region registry (UI layer): which body regions the app may take through the safety flow.
//
// A region is `enabled` only when ALL of these are true:
//   1. its red-flag question bank is complete and clinician-reviewed (the audit's problems 3 to 6 are closed),
//   2. the gate callers use that region's bank (Saud: see docs/review/region-wiring-change-request.md),
//   3. its pain zones, movements and narrowing data exist.
// Until then the region MUST stay `enabled: false`. A disabled region never reaches narrowing, the movements, the AI chat or a
// SAFE-only screen: the flow sends the patient to /report/region-unavailable instead (see regions/guard.ts and flow/SafeGuard.tsx).
//
// Enabling a region later is a one-line change: set its `enabled` flag to true. Do NOT flip a flag from the UI side alone.
import type { TKey } from '../i18n';

export type RegionKey =
  | 'shoulder' | 'knee' | 'lumbar' | 'ankle' | 'neck' | 'hip' | 'elbow'
  | 'wrist' | 'chest' | 'abdomen' | 'calf' | 'forearm' | 'head';

export interface RegionEntry {
  /** True for paired regions whose ids end in _left or _right ("shoulder_left"); false for midline regions ("neck"). The id must match. */
  sided: boolean;
  /** True only when the gate is wired for this region and its red-flag bank is complete. Fail closed: anything else is false. */
  enabled: boolean;
  /** Short name used inside sentences, e.g. "the demo covers {{regions}} only". Only set for regions that can be enabled today. */
  nameKey?: TKey;
}

export const REGIONS: Record<RegionKey, RegionEntry> = {
  shoulder: { sided: true, enabled: true, nameKey: 'regionNames.shoulder' },
  knee: { sided: true, enabled: false },
  lumbar: { sided: false, enabled: false },
  ankle: { sided: true, enabled: false },
  neck: { sided: false, enabled: false },
  hip: { sided: true, enabled: false },
  elbow: { sided: true, enabled: false },
  wrist: { sided: true, enabled: false },
  chest: { sided: false, enabled: false },
  abdomen: { sided: false, enabled: false },
  calf: { sided: true, enabled: false },
  forearm: { sided: true, enabled: false },
  head: { sided: false, enabled: false },
};

export const REGION_KEYS = Object.keys(REGIONS) as RegionKey[];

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

export function enabledRegionKeys(): RegionKey[] {
  return REGION_KEYS.filter((k) => REGIONS[k].enabled === true);
}

/** The side-level region id of a region key, e.g. ("shoulder", "left") -> "shoulder_left". */
export function regionIdFor(key: RegionKey, side: 'left' | 'right'): string {
  return `${key}_${side}`;
}
