// Which safety bank an intake uses. Draft, awaiting clinician review.
//
// The app records a region id such as "shoulder_right" (paired) or "neck" (midline). The region REGISTRY decides what is a valid
// id (regions/registry.ts regionKeyOf), so there is one resolver, not two that can drift apart. Nothing recorded at all
// (null or undefined) is a legacy shoulder-only intake and gives the shoulder. Anything else that is not a registered region id
// (a typo, "hand", "shoulder_right_top", the wrong side form) becomes '' and fails closed in the gate: it is NEVER turned into
// the shoulder.
import { regionKeyOf } from '../regions/registry';

export const LEGACY_REGION = 'shoulder';

/** The region named by a region id, or null when no region was recorded. '' when something was recorded but is not a region id. */
export function regionName(regionId: unknown): string | null {
  if (regionId === null || regionId === undefined) return null;
  return typeof regionId === 'string' ? (regionKeyOf(regionId) ?? '') : '';
}

/** The region to hand to the gate: the recorded one, or the shoulder when nothing was recorded. */
export const gateRegion = (regionId: unknown): string => regionName(regionId) ?? LEGACY_REGION;
