// The pictures of the knee, ankle and lower-back movements: poses over time and the rigid pieces they turn. Pure (no three.js), so
// it can be tested. EVERY ANGLE HERE IS A DRAFT TEST VALUE for a picture only, chosen to show the written step. It is not a
// target, a range of motion or a threshold, nothing measures or scores the patient against it, and no clinician has reviewed it.
// The written instruction is what the patient follows. A movement with no entry here keeps the still picture.
//
// Axes (from the mesh): +y up, +z forward, +x the patient's left (the right side is on -x). Metres. Matrices as in rig.ts.
import rigData from '../data/leg_rig.json';
import { aboutPivot, apply, identity, mul, rotation, translation } from './rig';
import type { Mat4, Sex, Side, Vec3 } from './rig';

export type LegSide = 'r' | 'l';
export interface LegJoints { hip: Vec3; knee: Vec3; ankle: Vec3; ball: Vec3; heel: Vec3 }
export interface LegRig { joints: Record<LegSide, LegJoints>; lumbar: Vec3; segments: Record<string, string[]> }
export const legRigFor = (sex: Sex = 'male'): LegRig => (rigData as unknown as Record<Sex, LegRig>)[sex];

export type Piece = 'torso' | 'pelvis' | `${'thigh' | 'shank' | 'foot' | 'toes'}_${LegSide}`;
export const PIECES: Piece[] = ['torso', 'pelvis', 'thigh_r', 'shank_r', 'foot_r', 'toes_r', 'thigh_l', 'shank_l', 'foot_l', 'toes_l'];

/** One leg, in degrees. "Outward" and "toward the midline" are the same words for both sides. */
export interface LegPose {
  /** Thigh lifted forward at the hip. */
  hip: number;
  knee: number;
  /** Leg moved toward the midline. */
  cross: number;
  /** Thigh turned outward about its own length. */
  thighTurn: number;
  /** Lower leg and foot turned outward about the length of the shin. */
  shinTurn: number;
  /** Foot pointed down (a negative value lifts the toes). */
  point: number;
  /** Sole turned outward (a negative value turns it inward). */
  sole: number;
  /** Toes curled down. */
  curl: number;
}
export interface BodyPose {
  painful: LegPose;
  other: LegPose;
  /** Upper body bent forward at the hips. */
  lean: number;
  /** Upper body bent sideways at the lower back; positive is toward the patient's right. */
  bend: number;
}

/**
 * What stays still while the movement plays:
 *  seated  the seat: the body is placed once so that seated feet are on the floor;
 *  balls   the balls of the feet stay on the floor (the body rises and falls over them);
 *  lowest  whichever heel or ball is lowest stays on the floor (walking).
 */
export type Support = 'seated' | 'balls' | 'lowest';
export interface LegMovement {
  support: Support;
  loopSeconds: number;
  /** Where the viewer stands: from the painful side and a little in front, or from the front. */
  view: 'side' | 'front';
  /** The toes stay flat on the floor while the heel lifts. */
  toesFlat?: boolean;
  /** Seated heel lift: the thigh rises just enough for the ball of the foot to stay on the floor. */
  seatedHeelLift?: boolean;
  /** An arrow for the hand that resists: where, and which way it pushes. */
  resist?: { at: 'knee' | 'foot'; push: 'outward' | 'inward' };
  /** Key poses over one loop (t from 0 to 1, first and last alike). */
  frames: { t: number; pose: BodyPose }[];
}

const STAND: LegPose = { hip: 0, knee: 0, cross: 0, thighTurn: 0, shinTurn: 0, point: 0, sole: 0, curl: 0 };
const SIT: LegPose = { ...STAND, hip: 90, knee: 90 };
const leg = (base: LegPose, over: Partial<LegPose> = {}): LegPose => ({ ...base, ...over });
const body = (painful: LegPose, other: LegPose = painful, over: Partial<BodyPose> = {}): BodyPose => ({ painful, other, lean: 0, bend: 0, ...over });

/** Start, move out, hold, come back slower, rest. */
const outAndBack = (start: BodyPose, far: BodyPose) => [
  { t: 0, pose: start }, { t: 0.1, pose: start }, { t: 0.4, pose: far }, { t: 0.55, pose: far }, { t: 0.92, pose: start }, { t: 1, pose: start },
];

const raise = outAndBack(body(STAND), body(leg(STAND, { point: 28 })));

export const LEG_MOVEMENTS: Record<string, LegMovement> = {
  // ---- knee
  seated_knee_straighten: { support: 'seated', loopSeconds: 6, view: 'side',
    // the other ankle rests on top and presses down
    frames: outAndBack(body(SIT, leg(SIT, { hip: 94, knee: 80, cross: 9 })), body(leg(SIT, { knee: 15 }), leg(SIT, { hip: 94, knee: 14, cross: 9 }))) },
  seated_heel_pull: { support: 'seated', loopSeconds: 6, view: 'side',
    // the other foot is hooked in front of the painful ankle
    frames: outAndBack(body(leg(SIT, { knee: 74 }), leg(SIT, { knee: 62, cross: 9 })), body(leg(SIT, { knee: 106 }), leg(SIT, { knee: 94, cross: 9 }))) },
  sit_to_stand: { support: 'balls', loopSeconds: 7, view: 'side', frames: [
    { t: 0, pose: body(SIT) }, { t: 0.08, pose: body(SIT) },
    { t: 0.22, pose: body(leg(STAND, { hip: 82, knee: 82 }), undefined, { lean: 38 }) },
    { t: 0.42, pose: body(STAND) }, { t: 0.55, pose: body(STAND) },
    { t: 0.76, pose: body(leg(STAND, { hip: 82, knee: 82 }), undefined, { lean: 38 }) },
    { t: 0.94, pose: body(SIT) }, { t: 1, pose: body(SIT) }] },
  calf_raise: { support: 'balls', loopSeconds: 5, view: 'side', toesFlat: true, frames: raise },
  seated_turn_in: { support: 'seated', loopSeconds: 5, view: 'front', resist: { at: 'foot', push: 'outward' },
    frames: outAndBack(body(SIT), body(leg(SIT, { shinTurn: -22 }), SIT)) },
  seated_turn_out: { support: 'seated', loopSeconds: 5, view: 'front', resist: { at: 'foot', push: 'inward' },
    frames: outAndBack(body(SIT), body(leg(SIT, { shinTurn: 22 }), SIT)) },
  // ---- ankle
  heel_walk: { support: 'lowest', loopSeconds: 4, view: 'side', frames: (() => {
    const forward = leg(STAND, { hip: 18, knee: 6, point: -20 });
    const behind = leg(STAND, { hip: -10, knee: 6, point: -20 });
    const passing = leg(STAND, { hip: 14, knee: 36, point: -20 });
    const stance = leg(STAND, { point: -20 });
    return [{ t: 0, pose: body(forward, behind) }, { t: 0.25, pose: body(stance, passing) }, { t: 0.5, pose: body(behind, forward) },
      { t: 0.75, pose: body(passing, stance) }, { t: 1, pose: body(forward, behind) }];
  })() },
  standing_calf_raise: { support: 'balls', loopSeconds: 5, view: 'side', toesFlat: true, frames: raise },
  seated_calf_raise: { support: 'seated', loopSeconds: 5, view: 'side', toesFlat: true, seatedHeelLift: true,
    frames: outAndBack(body(SIT), body(leg(SIT, { point: 28 }))) },
  sole_out_against_hand: { support: 'seated', loopSeconds: 5, view: 'front', resist: { at: 'foot', push: 'inward' },
    frames: outAndBack(body(SIT), body(leg(SIT, { sole: 22 }), SIT)) },
  sole_in_against_hand: { support: 'seated', loopSeconds: 5, view: 'front', resist: { at: 'foot', push: 'outward' },
    frames: outAndBack(body(SIT), body(leg(SIT, { sole: -22 }), SIT)) },
  toe_curl: { support: 'seated', loopSeconds: 4, view: 'side', frames: outAndBack(body(SIT), body(leg(SIT, { curl: 40 }), SIT)) },
  // ---- lower back (the back arch, bridge and side-lying leg lift are never shown: they are not in the patient flow)
  standing_side_bend: { support: 'balls', loopSeconds: 8, view: 'front', frames: [
    { t: 0, pose: body(STAND) }, { t: 0.05, pose: body(STAND) }, { t: 0.22, pose: body(STAND, STAND, { bend: 24 }) },
    { t: 0.3, pose: body(STAND, STAND, { bend: 24 }) }, { t: 0.5, pose: body(STAND) }, { t: 0.72, pose: body(STAND, STAND, { bend: -24 }) },
    { t: 0.8, pose: body(STAND, STAND, { bend: -24 }) }, { t: 0.97, pose: body(STAND) }, { t: 1, pose: body(STAND) }] },
  seated_knee_lift: { support: 'seated', loopSeconds: 5, view: 'side',
    frames: outAndBack(body(SIT), body(leg(SIT, { hip: 114, knee: 104 }), SIT)) },
  seated_leg_turn_out: { support: 'seated', loopSeconds: 5, view: 'front', resist: { at: 'knee', push: 'inward' },
    frames: outAndBack(body(SIT), body(leg(SIT, { thighTurn: 22 }), SIT)) },
};

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = <T extends object>(a: T, b: T, k: number): T => Object.fromEntries(Object.entries(a).map(([key, v]) => {
  const w = (b as Record<string, unknown>)[key];
  return [key, typeof v === 'number' ? v + ((w as number) - v) * k : mix(v as object, w as object, k)];
})) as T;

/** The pose at time t of a loop (t is taken modulo 1). */
export function legPoseAt(m: LegMovement, t: number): BodyPose {
  const u = ((t % 1) + 1) % 1;
  const next = m.frames.findIndex((f) => f.t >= u);
  if (next <= 0) return m.frames[0].pose;
  const a = m.frames[next - 1];
  const b = m.frames[next];
  return mix(a.pose, b.pose, ease((u - a.t) / (b.t - a.t || 1)));
}

/** The time of the far end of the movement (the picture shown with reduced motion). */
export const farTime = (m: LegMovement): number => (m.support === 'lowest' ? 0 : m.frames[2].t);

const rad = (deg: number) => (deg * Math.PI) / 180;
const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];
const chain = (...m: Mat4[]) => m.reduce(mul, identity());

/** The four pieces of one leg, with the hip where it is in the standing model. `sg` is -1 for the right side, +1 for the left. */
function legMatrices(p: LegPose, j: LegJoints, sg: number, toesFlat: boolean) {
  const turn = (about: Vec3, pivot: Vec3, deg: number) => aboutPivot(rotation(about, rad(deg)), pivot);
  const thigh = chain(turn(Z, j.hip, -sg * p.cross), turn(X, j.hip, -p.hip), turn(Y, j.hip, sg * p.thighTurn));
  const shank = chain(thigh, turn(X, j.knee, p.knee), turn(Y, j.knee, sg * p.shinTurn));
  const foot = chain(shank, turn(X, j.ankle, p.point), turn(Z, j.ankle, sg * p.sole));
  const toes = chain(foot, turn(X, j.ball, p.curl - (toesFlat ? p.point : 0)));
  return { thigh, shank, foot, toes };
}

const mean = (points: Vec3[]): Vec3 => [0, 1, 2].map((i) => points.reduce((s, v) => s + v[i], 0) / points.length) as Vec3;
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** For the seated heel lift: how far the thigh must rise so the ball of the foot stays at its seated height. */
function heelLiftThigh(p: LegPose, j: LegJoints, sg: number, floorY: number): number {
  let low = 0;
  let high = 40;
  for (let i = 0; i < 24; i++) {
    const d = (low + high) / 2;
    const m = legMatrices({ ...p, hip: p.hip + d, knee: p.knee + d }, j, sg, true);
    if (apply(m.foot, j.ball)[1] < floorY) low = d; else high = d;
  }
  return low;
}

export interface LegTransforms {
  pieces: Record<Piece, Mat4>;
  /** The shift that keeps the supporting foot on the floor; already inside every piece. */
  shift: Vec3;
}

/** The transform of every piece for a movement at time t, for the painful side given (rest coordinates in, posed out). */
export function legTransforms(m: LegMovement, t: number, side: Side, sex: Sex = 'male'): LegTransforms {
  const rig = legRigFor(sex);
  const pose = legPoseAt(m, t);
  const painful: LegSide = side === 'left' ? 'l' : 'r';
  const poses: Record<LegSide, LegPose> = { r: painful === 'r' ? pose.painful : pose.other, l: painful === 'l' ? pose.painful : pose.other };
  const sides: LegSide[] = ['r', 'l'];
  const sg = (s: LegSide) => (s === 'r' ? -1 : 1);

  // the seated body is placed once, from the plain seated pose: the seat does not move
  const seated = sides.map((s) => apply(legMatrices(SIT, rig.joints[s], sg(s), false).foot, rig.joints[s].ball));
  const floor = mean(sides.map((s) => rig.joints[s].ball));
  const seatShift = minus(floor, mean(seated));

  const legs = Object.fromEntries(sides.map((s) => {
    let p = poses[s];
    if (m.seatedHeelLift && p.point > 0) {
      const seatedBallY = apply(legMatrices(SIT, rig.joints[s], sg(s), false).foot, rig.joints[s].ball)[1];
      const d = heelLiftThigh(p, rig.joints[s], sg(s), seatedBallY);
      p = { ...p, hip: p.hip + d, knee: p.knee + d };
    }
    return [s, legMatrices(p, rig.joints[s], sg(s), !!m.toesFlat)];
  })) as Record<LegSide, ReturnType<typeof legMatrices>>;

  let shift: Vec3;
  if (m.support === 'seated') shift = seatShift;
  else if (m.support === 'balls') shift = minus(floor, mean(sides.map((s) => apply(legs[s].foot, rig.joints[s].ball))));
  else {
    const lowest = Math.min(...sides.flatMap((s) => [apply(legs[s].foot, rig.joints[s].heel)[1], apply(legs[s].foot, rig.joints[s].ball)[1]]));
    shift = [0, floor[1] - lowest, 0];
  }

  const hips = mean([rig.joints.r.hip, rig.joints.l.hip]);
  const pelvis = aboutPivot(rotation(X, rad(pose.lean)), hips);
  const torso = mul(pelvis, aboutPivot(rotation(Z, rad(pose.bend)), rig.lumbar));
  const placed = (x: Mat4) => mul(translation(shift), x);
  const pieces = { pelvis: placed(pelvis), torso: placed(torso) } as Record<Piece, Mat4>;
  for (const s of sides) for (const part of ['thigh', 'shank', 'foot', 'toes'] as const) pieces[`${part}_${s}`] = placed(legs[s][part]);
  return { pieces, shift };
}

/** Where the resisting hand's arrow touches, and which way it pushes. Null for a movement without one. */
export function resistArrow(m: LegMovement, t: number, side: Side, sex: Sex = 'male'): { at: Vec3; direction: Vec3 } | null {
  if (!m.resist) return null;
  const rig = legRigFor(sex);
  const s: LegSide = side === 'left' ? 'l' : 'r';
  const j = rig.joints[s];
  const { pieces } = legTransforms(m, t, side, sex);
  const at = m.resist.at === 'knee' ? apply(pieces[`thigh_${s}`], j.knee)
    : apply(pieces[`foot_${s}`], [(j.ankle[0] + j.ball[0]) / 2, (j.ankle[1] + j.ball[1]) / 2, (j.ankle[2] + j.ball[2]) / 2]);
  const outward = s === 'r' ? -1 : 1;
  return { at, direction: [m.resist.push === 'outward' ? outward : -outward, 0, 0] };
}

/** The seat drawn under a seated movement: centre and size, in posed coordinates. */
export function seatBox(side: Side, sex: Sex = 'male'): { centre: Vec3; size: Vec3 } {
  const rig = legRigFor(sex);
  const { pieces } = legTransforms(LEG_MOVEMENTS.seated_knee_lift, 0, side, sex);
  const hip = apply(pieces.thigh_r, rig.joints.r.hip);
  const knee = apply(pieces.thigh_r, rig.joints.r.knee);
  const top = Math.min(hip[1], knee[1]) - 0.085;
  const front = knee[2] - 0.07;
  const back = hip[2] - 0.13;
  return { centre: [0, top - 0.02, (front + back) / 2], size: [0.4, 0.04, front - back] };
}

/** The rig piece of a mesh; anything not listed stays with the upper body. */
export function legPieceLookup(sex: Sex = 'male'): (meshName: string) => Piece {
  const map = new Map<string, Piece>();
  for (const [piece, names] of Object.entries(legRigFor(sex).segments)) for (const n of names) map.set(n, piece as Piece);
  return (name) => map.get(name) ?? 'torso';
}
