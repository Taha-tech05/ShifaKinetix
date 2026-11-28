// A narrowing candidate and the structures on the 3D body that stand for it. For the shoulder a candidate IS a structure of its map. For
// every other region a candidate is a muscle of shared/narrowing_<region>.json (the same ids the server reports), which can be more than
// one structure on the model. Draft, awaiting clinician review.
import { mapOf } from '../regions/maps';
import { REGION_KEYS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import type { Side } from '../regions/types';
import { REGION_NARROWING } from './regionData';

const muscleOf = (region: RegionKey, id: string) => REGION_NARROWING[region]?.muscles.find((m) => m.id === id);

/** The structure ids to highlight for a candidate or structure id. A midline region (no side) shows both sides. */
export function structureIdsOf(region: RegionKey, id: string, side: Side | null): string[] {
  const muscle = muscleOf(region, id);
  if (!muscle) return [id];
  return side ? muscle.structureIds[side] : [...muscle.structureIds.right, ...muscle.structureIds.left];
}

/** structureIdsOf for a list, without repeats. */
export const expandStructureIds = (region: RegionKey, ids: readonly string[], side: Side | null): string[] =>
  [...new Set(ids.flatMap((id) => structureIdsOf(region, id, side)))];

/** The display name of a candidate or structure id. Looks in the given region first, then in every region. */
export function muscleName(id: string, region?: RegionKey | null): string {
  for (const key of region ? [region, ...REGION_KEYS] : REGION_KEYS) {
    const name = muscleOf(key, id)?.name ?? mapOf(key).structures[id]?.name;
    if (name) return name;
  }
  return id;
}
