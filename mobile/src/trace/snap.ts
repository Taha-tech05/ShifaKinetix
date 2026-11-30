// Pain trace, first step: what area one traced point is in (docs/trace-and-description-plan.md section 6, "Snapping").
// Pure. Nothing calls it yet: there is no trace screen. `subRegionFromPoint` and tapping are unchanged.
// A trace never affects the safety gate. A mesh match is not proof that the label is anatomically right. Draft, awaiting clinician review.
import { movementsFor } from '../movement/regionMovements';
import { mapOf } from '../regions/maps';
import { enabledRegionKeys } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { structureIdOfMesh } from '../regions/regionMap';
import { subRegionFromPoint } from '../regions/subregion';
import type { BodySex, Point3D, SubRegionId } from '../regions/types';

export interface Candidate { regionId: string; subRegionId: SubRegionId }
export type Resolution = 'zone' | 'sub_region' | 'ambiguous' | 'unmapped';

export interface Snapped {
  /** Null when the point is ambiguous or unmapped: a result is never forced. */
  regionId: string | null;
  subRegionId: SubRegionId | null;
  /** Only a zone id that existing data gives for this sub-region, and only when there is exactly one. Never built from names. */
  zoneId: string | null;
  resolution: Resolution;
  /** All the areas it could be, kept when ambiguous. */
  candidates?: Candidate[];
}

/** True when this region id's own map lists the mesh (so a left mesh never supports the right side). */
function mapHolds(key: RegionKey, regionId: string, meshName: string): boolean {
  const structureId = structureIdOfMesh(meshName, key);
  if (!structureId) return false;
  const region = mapOf(key).regions.find((r) => r.id === regionId);
  return !!region && Object.values(region.subRegions).some((ids) => ids.includes(structureId));
}

/** The one zone id the pain-zone data links to a sub-region of a region, or null when it links none or several. */
export function zoneFor(key: RegionKey, subRegionId: SubRegionId): string | null {
  const found = new Set<string>();
  for (const movement of movementsFor(key)) {
    for (const zone of movement.pain_zones ?? []) if (zone.subRegions?.includes(subRegionId)) found.add(zone.id);
  }
  return found.size === 1 ? [...found][0] : null;
}

/**
 * Snap one hit point on a mesh. Every region whose geometry covers the point is a candidate; only those whose map also lists the
 * mesh that was hit are kept. One left: resolved. Several: ambiguous. None: unmapped.
 */
export function snapPoint(point: Point3D, meshName: string, sex: BodySex = 'male', scope: readonly RegionKey[] = enabledRegionKeys()): Snapped {
  const kept: (Candidate & { key: RegionKey })[] = [];
  for (const key of scope) {
    const hit = subRegionFromPoint(point, sex, [key]); // one region at a time: no nearest-region choice between overlaps
    if (hit && mapHolds(key, hit.regionId, meshName)) kept.push({ key, regionId: hit.regionId, subRegionId: hit.subRegionId });
  }
  if (kept.length === 1) {
    const { key, regionId, subRegionId } = kept[0];
    const zoneId = zoneFor(key, subRegionId);
    return { regionId, subRegionId, zoneId, resolution: zoneId ? 'zone' : 'sub_region' };
  }
  const none = { regionId: null, subRegionId: null, zoneId: null };
  if (kept.length === 0) return { ...none, resolution: 'unmapped' };
  return { ...none, resolution: 'ambiguous', candidates: kept.map(({ regionId, subRegionId }) => ({ regionId, subRegionId })) };
}
