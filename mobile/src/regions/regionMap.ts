// Region map: region -> sub-region -> structure, from shared/regions_shoulder.json (built by
// scripts/build-region-map.mjs from the structure names). Draft, awaiting clinician review.
import { mapOf } from './maps';
import { REGION_KEYS, regionKeyOf } from './registry';
import type { RegionKey } from './registry';
import type { BodyLayer, BodySelection, SubRegionId } from './types';

export interface MapStructure {
  label: string;
  name: string;
  side: 'left' | 'right' | null;
  kind: BodyLayer;
  subRegions: SubRegionId[];
  rules: string[];
  meshNames: string[];
  source: string;
  review: string;
}

export interface MapRegion {
  id: string;
  /** Null for a midline region (no side). */
  side: 'left' | 'right' | null;
  labels: { en: string; ur: string; roman: string };
  subRegions: Record<SubRegionId, string[]>;
}

export interface RegionMapData {
  label: string;
  /** Absent in the shoulder file (built earlier). */
  region?: string;
  sided?: boolean;
  subRegions: { id: SubRegionId; labels: { en: string; ur: string; roman: string } }[];
  regions: MapRegion[];
  structures: Record<string, MapStructure>;
  unmapped: { id: string; label: string; kind: BodyLayer; packRegions: string[]; meshCount: number }[];
}

/** The SHOULDER map (kept under its old name: the shoulder-only code paths still read it). Other regions: mapOf(key) in maps.ts. */
export const REGION_MAP: RegionMapData = mapOf('shoulder');

/** "exact": one structure is highlighted. "region": every structure of the tapped area is highlighted. */
export type IntakeMode = 'exact' | 'region';

const byMeshCache = new Map<RegionKey, Map<string, string>>();
function meshIndex(key: RegionKey): Map<string, string> {
  let idx = byMeshCache.get(key);
  if (!idx) {
    idx = new Map();
    for (const [id, s] of Object.entries(mapOf(key).structures)) for (const m of s.meshNames) idx.set(m, id);
    byMeshCache.set(key, idx);
  }
  return idx;
}

/** The map structure a mesh belongs to, or null when the mesh is not in that region's map. `key` defaults to the shoulder (the older callers). */
export function structureIdOfMesh(meshName: string, key: RegionKey = 'shoulder'): string | null {
  return meshIndex(key).get(meshName) ?? null;
}

/** All structures of a side and sub-region, optionally only one layer. */
export function structuresIn(regionId: string, subRegionId: SubRegionId, kind?: BodyLayer): { id: string; structure: MapStructure }[] {
  const key = regionKeyOf(regionId);
  if (!key) return [];
  const map = mapOf(key);
  const region = map.regions.find((r) => r.id === regionId);
  if (!region) return [];
  return (region.subRegions[subRegionId] ?? [])
    .map((id) => ({ id, structure: map.structures[id] }))
    .filter((x) => x.structure && (!kind || x.structure.kind === kind));
}

/**
 * Mesh names to highlight for a selection.
 * - exact: only the structure that was hit (all its meshes, e.g. both halves of one muscle). Nothing without a hit.
 * - region: every structure of the tapped side and sub-region in the active layer (the whole area).
 */
export function highlightNamesFor(selection: BodySelection | null, mode: IntakeMode): string[] {
  if (!selection) return [];
  if (mode === 'exact') {
    const hit = selection.hitStructure;
    if (!hit) return [];
    const key = regionKeyOf(selection.regionId);
    const id = key ? structureIdOfMesh(hit.meshName, key) : null;
    return id && key ? [...mapOf(key).structures[id].meshNames] : [hit.meshName];
  }
  return structuresIn(selection.regionId, selection.subRegionId, selection.layer).flatMap((x) => x.structure.meshNames);
}

/**
 * Mesh names of structure ids, looked up in the region's own map first. A muscle that crosses into a region is often listed in another
 * region's map only (the biceps is in the shoulder map), so the other maps are searched next. An id in no map has nothing to highlight.
 */
export function meshNamesOfStructuresIn(key: RegionKey, ids: string[]): string[] {
  return ids.flatMap((id) => {
    const own = mapOf(key).structures[id];
    const found = own ?? REGION_KEYS.map((k) => mapOf(k).structures[id]).find(Boolean);
    return found?.meshNames ?? [];
  });
}

/** Map structure-level match bands to every model mesh that represents the structure. Overlaps keep the strongest band. */
export function meshLevelsOfStructuresIn(key: RegionKey, levels: Record<string, 'low' | 'moderate' | 'higher'>): Record<string, 'low' | 'moderate' | 'higher'> {
  const rank = { low: 0, moderate: 1, higher: 2 } as const;
  const out: Record<string, 'low' | 'moderate' | 'higher'> = {};
  for (const [id, level] of Object.entries(levels)) {
    const own = mapOf(key).structures[id];
    const found = own ?? REGION_KEYS.map((k) => mapOf(k).structures[id]).find(Boolean);
    for (const name of found?.meshNames ?? []) {
      if (!out[name] || rank[level] > rank[out[name]]) out[name] = level;
    }
  }
  return out;
}

/** Mesh names of the given structure ids (for result highlights). */
export function meshNamesOfStructures(ids: string[]): string[] {
  return ids.flatMap((id) => REGION_MAP.structures[id]?.meshNames ?? []);
}
