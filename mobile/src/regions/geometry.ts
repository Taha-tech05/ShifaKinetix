// Geometry of the 12 non-shoulder regions: joint anchor per sex, search radius, and the boxes that turn a tapped point into a sub-region.
// Data: ./data/geometry.json, built by scripts/build-region-maps.mjs from the pack (anchors are measured per sex; radius and boxes are
// software policy / to confirm). The shoulder keeps its older constants in subregion.ts and is NOT in this file. Draft, awaiting clinician review.
import data from './data/geometry.json';
import type { RegionKey } from './registry';
import type { BodySex, Point3D, Side, SubRegionId } from './types';

/** [low, high] in metres from the anchor; null on either end (or instead of the pair) is open. */
type Range = [number | null, number | null] | null;
export type Box = [id: string, u: Range, v: Range, w: Range];

export interface RegionGeometry {
  sided: boolean;
  anchor: Record<BodySex, Point3D>;
  radius: number;
  boxes: Box[];
  camera: Record<BodySex, { position: [number, number, number]; target: [number, number, number]; fov: number; zoom: number }>;
}

export type GeometryKey = Exclude<RegionKey, 'shoulder'>;
const GEOMETRY = (data as unknown as { regions: Record<GeometryKey, RegionGeometry> }).regions;

export const isGeometryKey = (k: string): k is GeometryKey => Object.prototype.hasOwnProperty.call(GEOMETRY, k);
export const geometryKeys = (): GeometryKey[] => Object.keys(GEOMETRY) as GeometryKey[];
export const geometryOf = (key: GeometryKey): RegionGeometry => GEOMETRY[key];

const mirror = (p: Point3D): Point3D => ({ x: -p.x, y: p.y, z: p.z });

/** The joint anchor of a region for a body. Sided regions are measured on the right; the left one is the mirror image. Midline regions: side is ignored. */
export function geometryAnchor(key: GeometryKey, side: Side | null, sex: BodySex): Point3D {
  const g = GEOMETRY[key];
  const p = g.anchor[sex];
  return g.sided && side === 'left' ? mirror(p) : { ...p };
}

const gap = (v: number, r: Range): number => {
  if (!r) return 0;
  const [lo, hi] = r;
  if (lo !== null && v < lo) return lo - v;
  if (hi !== null && v > hi) return v - hi;
  return 0;
};

export interface GeometryHit {
  side: Side | null;
  subRegionId: SubRegionId;
  /** Distance to the anchor divided by the region's radius: 0 at the joint, 1 at the edge. Used to pick the nearest region. */
  distance: number;
}

/**
 * Where a point is in a region: the side (sided regions: the nearer joint), and the sub-region whose box is nearest (0 when inside).
 * Null when the point is further from the anchor than the region's radius. Ties go to the box listed first.
 */
export function classifyPoint(key: GeometryKey, p: Point3D, sex: BodySex): GeometryHit | null {
  const g = GEOMETRY[key];
  let side: Side | null = null;
  let a = geometryAnchor(key, null, sex);
  if (g.sided) {
    const right = geometryAnchor(key, 'right', sex);
    const left = geometryAnchor(key, 'left', sex);
    const dr = Math.hypot(p.x - right.x, p.y - right.y, p.z - right.z);
    const dl = Math.hypot(p.x - left.x, p.y - left.y, p.z - left.z);
    side = dr <= dl ? 'right' : 'left';
    a = side === 'right' ? right : left;
  }
  const d = Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
  if (!(d <= g.radius)) return null;
  const dx = p.x - a.x;
  const u = side === 'right' ? -dx : dx; // outward for a sided region; the patient's left for a midline one
  const v = p.y - a.y;
  const w = p.z - a.z;
  let best: Box | null = null;
  let bestGap = Infinity;
  for (const box of g.boxes) {
    const gp = Math.hypot(gap(u, box[1]), gap(v, box[2]), gap(w, box[3]));
    if (gp < bestGap) { best = box; bestGap = gp; }
  }
  return best ? { side, subRegionId: best[0], distance: d / g.radius } : null;
}

const mid = (r: Range): number => {
  if (!r) return 0;
  const [lo, hi] = r;
  if (lo !== null && hi !== null) return (lo + hi) / 2;
  if (lo !== null) return lo + 0.03;
  if (hi !== null) return hi - 0.03;
  return 0;
};

/** A rough 3D point inside a sub-region (centre of its first box), for the list fallback and for tests. Null for an id the region does not have. */
export function geometryApproximatePoint(key: GeometryKey, side: Side | null, subRegionId: SubRegionId, sex: BodySex): Point3D | null {
  const box = GEOMETRY[key].boxes.find((b) => b[0] === subRegionId);
  if (!box) return null;
  const a = geometryAnchor(key, side, sex);
  const u = mid(box[1]);
  const dx = side === 'right' ? -u : u;
  return { x: a.x + dx, y: a.y + mid(box[2]), z: a.z + mid(box[3]) };
}
