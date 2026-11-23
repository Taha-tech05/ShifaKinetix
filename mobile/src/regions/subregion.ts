import { formatMeshLabel } from '../screens/model3d/meshNameUtils';
import { regionIdFor } from './registry';
import type { HitStructure, BodyLayer, BodySex, Point3D, Side, SubRegionId } from './types';

// Approximate centre of each humeral head, taken from the top 4.5 cm of the humerus mesh in body-lite.json
// and moved down 2 cm. TO CONFIRM with a clinician or an anatomy reference; it is only used to label a tap.
export const JOINTS: Record<Side, Point3D> = {
  right: { x: -0.166, y: 1.365, z: -0.026 },
  left: { x: 0.166, y: 1.365, z: -0.026 },
};
/** The same points from the female pack (body-lite-female.json, same rule: top 4.5 cm of the humerus, 2 cm down). Placeholder until the model is reviewed. */
export const JOINTS_FEMALE: Record<Side, Point3D> = {
  right: { x: -0.148, y: 1.263, z: -0.024 },
  left: { x: 0.149, y: 1.263, z: -0.024 },
};
export const jointsFor = (sex: BodySex = 'male'): Record<Side, Point3D> => (sex === 'female' ? JOINTS_FEMALE : JOINTS);

/** Taps further than this from a shoulder joint (metres) are not a shoulder tap. */
export const SHOULDER_RADIUS = 0.22;
/** Points more than this far below the joint are the upper arm, not the shoulder. */
export const MAX_BELOW_JOINT = 0.12;

export const SUB_REGIONS: SubRegionId[] = ['front', 'back', 'top', 'side', 'scapular'];

export interface SubRegionResult {
  side: Side;
  regionId: string;
  subRegionId: SubRegionId;
}

const dist = (a: Point3D, b: Point3D) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * Label a tapped point by side and sub-region, or null if it is not near a shoulder.
 * The body faces +z and the patient's right is at negative x. The sub-region is the direction the point lies
 * from the joint: top (up), front (+z), back (-z), side (outward) or scapular (behind and towards the midline, the
 * shoulder blade and upper back). Heuristic, not clinically reviewed.
 */
export function subRegionFromPoint(p: Point3D, sex: BodySex = 'male'): SubRegionResult | null {
  const joints = jointsFor(sex);
  const side: Side = dist(p, joints.right) <= dist(p, joints.left) ? 'right' : 'left';
  const j = joints[side];
  if (dist(p, j) > SHOULDER_RADIUS) return null;
  const dx = p.x - j.x, dy = p.y - j.y, dz = p.z - j.z;
  if (dy < -MAX_BELOW_JOINT) return null;
  const outward = side === 'right' ? -dx : dx;
  const inward = -outward;
  // Shoulder blade: both behind the joint and towards the midline. Weighted so it wins over plain "back" there.
  const scapular = 1.5 * Math.min(inward - 0.02, -dz);
  const scores: [SubRegionId, number][] = [
    ['top', dy],
    ['front', dz],
    ['back', -dz],
    ['side', outward],
    ['scapular', scapular],
  ];
  const best = scores.reduce((b, s) => (s[1] > b[1] ? s : b), scores[0]);
  return { side, regionId: regionIdFor('shoulder', side), subRegionId: best[0] };
}

/** Rough 3D point for the figure and list fallbacks, which have no real hit point. */
export function approximatePoint(side: Side, sub: SubRegionId, sex: BodySex = 'male'): Point3D {
  const j = jointsFor(sex)[side];
  const out = side === 'right' ? -1 : 1;
  const d = 0.05;
  switch (sub) {
    case 'top': return { x: j.x, y: j.y + d, z: j.z };
    case 'front': return { x: j.x, y: j.y, z: j.z + d };
    case 'back': return { x: j.x, y: j.y, z: j.z - d };
    case 'side': return { x: j.x + out * d, y: j.y, z: j.z };
    case 'scapular': return { x: j.x - out * 0.06, y: j.y, z: j.z - d };
  }
}

/** "Supraspinatus Muscle" from a raw mesh name: readable, English, side removed (the side is shown separately). */
export function structureName(meshName: string): string {
  return formatMeshLabel(meshName)
    .replace(/\s*\((Left|Right)\)\s*$/, '')
    .replace(/Uscle/, 'Muscle'); // typo in the source model: "Scapular_part_of_deltoid_uscle"
}

export function hitStructure(meshName: string, kind: BodyLayer): HitStructure {
  return { meshName, name: structureName(meshName), kind };
}
