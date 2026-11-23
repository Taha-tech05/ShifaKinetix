// Which safety bank an intake uses. Draft, awaiting clinician review. Mirrors server/app/evidence.py region_of.
//
// The app records a region id such as "shoulder_right_top"; its first part names the bank ("shoulder"). Nothing recorded at
// all (null or undefined) is a legacy shoulder-only intake and gives the shoulder. Anything else that is not a registered
// region (a malformed id, "hand") is returned as is and fails closed in the gate: it is NEVER turned into the shoulder.
export const LEGACY_REGION = 'shoulder';

/** The region named by a region id, or null when no region was recorded. */
export function regionName(regionId: unknown): string | null {
  if (regionId === null || regionId === undefined) return null;
  if (typeof regionId !== 'string') return '';
  return regionId.trim().split('_')[0].toLowerCase();
}

/** The region to hand to the gate: the recorded one, or the shoulder when nothing was recorded. */
export const gateRegion = (regionId: unknown): string => regionName(regionId) ?? LEGACY_REGION;
