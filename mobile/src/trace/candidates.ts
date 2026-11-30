// What a confirmed trace says about the CONFIRMED region only: a SET of that region's listed muscles in the traced sub-regions (no
// order, no score), and flags about where else the path went. It never reads or changes the safety check. Draft.
import { discriminatorIds, supportsOf } from '../narrowing/bank';
import { expandStructureIds } from '../narrowing/muscles';
import { sideOfRegion } from '../regions/labels';
import { structuresIn } from '../regions/regionMap';
import { regionKeyOf } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import type { SubRegionId } from '../regions/types';
import { TOO_MANY_CANDIDATES } from './policy';
import type { Resolution } from './snap';
import type { Stop } from './state';

/** Doctor-facing only. None of them changes a care level. */
export type TraceFlag = 'too_many_candidates' | 'crosses_regions' | 'touches_chest_jaw_abdomen';

/** The areas where a path always raises a flag: chest, abdomen, and the head map (which holds the jaw). */
const WATCHED: readonly RegionKey[] = ['chest', 'abdomen', 'head'];

/** Every muscle the region's fixed questions speak about, for the chosen side. */
function listedMuscles(key: RegionKey, regionId: string): string[] {
  const side = sideOfRegion(regionId) ?? 'right'; // a midline region's ids have no side
  return [...new Set(discriminatorIds(key).flatMap((id) => supportsOf(id, side, key)))].sort();
}

/** The listed muscles the path passed through. An ambiguous or unmapped stop, or one outside the confirmed region, adds nothing. */
export function traceCandidates(regionId: string, stops: readonly Stop[]): string[] {
  const key = regionKeyOf(regionId);
  if (!key) return [];
  const traced = new Set(stops.flatMap((s) => (s.regionId === regionId && s.subRegionId
    ? structuresIn(regionId, s.subRegionId as SubRegionId, 'muscle').map((x) => x.id) : [])));
  return listedMuscles(key, regionId).filter((id) => expandStructureIds(key, [id], sideOfRegion(regionId)).some((s) => traced.has(s)));
}

/**
 * Is any part of the path, or could it be, outside the chosen area? This decides the patient's warning (docs/review
 * trace-wording-zd2t.md and zd-s7-trace-other-regions.md). It counts a stop in another area, a stop that could be the chosen
 * area or another, and any point or stop whose area is unknown: only a part known to be inside counts as inside.
 */
export function mayBeOutside(regionId: string, stops: readonly Stop[], points: readonly { resolution: Resolution }[]): boolean {
  const inside = (s: Stop) => (s.regionId ? s.regionId === regionId
    : !!s.candidates?.length && s.candidates.every((c) => c.regionId === regionId));
  // a point with no area makes no stop (state.ts), so the points are read too
  return points.some((p) => p.resolution === 'unmapped') || !stops.every(inside);
}

export function traceFlags(regionId: string, stops: readonly Stop[], candidates: readonly string[]): TraceFlag[] {
  /** The region ids a stop is, or could be: an unresolved stop counts with every area it might be, which is the careful reading. */
  const places = stops.map((s) => (s.regionId ? [s.regionId] : (s.candidates ?? []).map((c) => c.regionId))).filter((p) => p.length > 0);
  const flags: TraceFlag[] = [];
  if (candidates.length > TOO_MANY_CANDIDATES) flags.push('too_many_candidates');
  if (places.some((p) => !p.includes(regionId))) flags.push('crosses_regions');
  if (places.some((p) => p.some((id) => WATCHED.includes(regionKeyOf(id) as RegionKey)))) flags.push('touches_chest_jaw_abdomen');
  return flags;
}
