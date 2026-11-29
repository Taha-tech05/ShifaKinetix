// The knee, ankle and lower-back movement pictures. The angles are draft test values: these tests check which movements have a
// picture, that each joint turns the way its written step says, and that the supporting foot stays on the floor.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { apply } from '../src/movement/rig';
import type { Side, Vec3 } from '../src/movement/rig';
import { farTime, LEG_MOVEMENTS, legPieceLookup, legPoseAt, legRigFor, legTransforms, PIECES, resistArrow, seatBox } from '../src/movement/legPose';
import type { LegSide, Piece } from '../src/movement/legPose';
import { movementsFor } from '../src/movement/regionMovements';
import { REGION_KEYS } from '../src/regions/registry';
import { buildLegSegments } from '../src/components/body3d/legBuild';
import { packExists, softTissueParts } from './support/traceMeasure';

const SEXES = ['male', 'female'] as const;
const SIDES: Side[] = ['right', 'left'];
const patientIds = ['knee', 'ankle', 'lumbar'].flatMap((k) => movementsFor(k as never).map((m) => m.id));

test('exactly the knee, ankle and lower-back movements patients are asked to do have a picture', () => {
  expect(Object.keys(LEG_MOVEMENTS).sort()).toEqual([...patientIds].sort());
  expect(patientIds).toHaveLength(15);
  // never the lumbar back arch, bridge, side-lying leg lift or a straight leg raise
  for (const id of Object.keys(LEG_MOVEMENTS)) expect(id).not.toMatch(/arch|bridge|side_lying|straight.?leg/i);
});

test('the nine other regions have no movement at all, so none of them can show a picture', () => {
  for (const key of REGION_KEYS.filter((k) => !['shoulder', 'knee', 'ankle', 'lumbar'].includes(k))) expect(movementsFor(key)).toEqual([]);
});

test('the rig file matches the body models', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-leg-rig.mjs'), '--check']).toString();
  expect(out).toContain('up to date');
});

describe.each(SEXES)('%s', (sex) => {
  const rig = legRigFor(sex);
  const floor = (rig.joints.r.ball[1] + rig.joints.l.ball[1]) / 2;
  const at = (id: string, t: number, side: Side, part: 'thigh' | 'shank' | 'foot' | 'toes' | 'pelvis' | 'torso', point: Vec3, leg: LegSide = side === 'right' ? 'r' : 'l') =>
    apply(legTransforms(LEG_MOVEMENTS[id], t, side, sex).pieces[(part === 'pelvis' || part === 'torso' ? part : `${part}_${leg}`) as Piece], point);

  test.each(Object.keys(LEG_MOVEMENTS))('%s: loops without a jump, and nothing goes through the floor', (id) => {
    const m = LEG_MOVEMENTS[id];
    const numbers = (t: number) => { const p = legPoseAt(m, t); return [p.lean, p.bend, ...Object.values(p.painful), ...Object.values(p.other)]; };
    numbers(0.99999999).forEach((v, i) => expect(v).toBeCloseTo(numbers(0)[i], 3)); // a walk never rests, so not exactly equal
    for (const side of SIDES) {
      for (let i = 0; i <= 40; i++) {
        const { pieces } = legTransforms(m, i / 40, side, sex);
        for (const p of PIECES) expect(pieces[p].every(Number.isFinite)).toBe(true);
        for (const leg of ['r', 'l'] as const) {
          for (const j of ['heel', 'ball'] as const) {
            // the toe curl turns the toes about the ball; a hanging or lifted foot is above the floor, never below it
            expect(apply(pieces[`foot_${leg}`], rig.joints[leg][j])[1]).toBeGreaterThan(floor - 0.025);
          }
        }
      }
    }
  });

  test.each(SIDES)('%s side: each movement turns the way its written step says', (side) => {
    const s: LegSide = side === 'right' ? 'r' : 'l';
    const j = rig.joints[s];
    const outward = side === 'right' ? -1 : 1; // the right side is on -x
    const start = (id: string, part: Parameters<typeof at>[3], p: Vec3) => at(id, 0, side, part, p);
    const far = (id: string, part: Parameters<typeof at>[3], p: Vec3) => at(id, farTime(LEG_MOVEMENTS[id]), side, part, p);
    const moved = (id: string, part: Parameters<typeof at>[3], p: Vec3, axis: 0 | 1 | 2) => far(id, part, p)[axis] - start(id, part, p)[axis];

    // straightening: the foot goes forward and up. Heel pull: the heel goes back.
    expect(moved('seated_knee_straighten', 'foot', j.ankle, 2)).toBeGreaterThan(0.2);
    expect(moved('seated_knee_straighten', 'foot', j.ankle, 1)).toBeGreaterThan(0.2);
    expect(moved('seated_heel_pull', 'foot', j.heel, 2)).toBeLessThan(-0.1);
    // turning the foot and lower leg in or out: the front of the foot goes toward, or away from, the midline
    expect(moved('seated_turn_in', 'foot', j.ball, 0) * outward).toBeLessThan(-0.02);
    expect(moved('seated_turn_out', 'foot', j.ball, 0) * outward).toBeGreaterThan(0.02);
    // the thigh turns outward, so the foot swings inward
    expect(moved('seated_leg_turn_out', 'foot', j.ankle, 0) * outward).toBeLessThan(-0.08);
    // turning the sole: a point under the foot's outer edge rises when the sole turns outward, and sinks when it turns inward
    const edge: Vec3 = [(j.ankle[0] + j.ball[0]) / 2 + outward * 0.04, floor, (j.ankle[2] + j.ball[2]) / 2];
    expect(moved('sole_out_against_hand', 'foot', edge, 1)).toBeGreaterThan(0.008);
    expect(moved('sole_in_against_hand', 'foot', edge, 1)).toBeLessThan(-0.008);
    // toes curl down
    const tip: Vec3 = [j.ball[0], j.ball[1] + 0.01, j.ball[2] + 0.07];
    expect(moved('toe_curl', 'toes', tip, 1)).toBeLessThan(-0.025);
    // lifting the knee toward the chest
    expect(moved('seated_knee_lift', 'thigh', j.knee, 1)).toBeGreaterThan(0.1);
  });

  test.each(['calf_raise', 'standing_calf_raise'])('%s: both heels lift, the balls of the feet stay on the floor, the body rises', (id) => {
    const t = farTime(LEG_MOVEMENTS[id]);
    for (const leg of ['r', 'l'] as const) {
      expect(at(id, t, 'right', 'foot', rig.joints[leg].heel, leg)[1]).toBeGreaterThan(floor + 0.05);
      expect(at(id, t, 'right', 'foot', rig.joints[leg].ball, leg)[1]).toBeCloseTo(floor, 3);
    }
    expect(at(id, t, 'right', 'torso', [0, 1.4, 0])[1]).toBeGreaterThan(1.43);
  });

  test('seated calf raise: the heels lift and the knees rise, the balls stay down, and the seat does not move', () => {
    const t = farTime(LEG_MOVEMENTS.seated_calf_raise);
    const j = rig.joints.r;
    expect(at('seated_calf_raise', t, 'right', 'foot', j.heel)[1]).toBeGreaterThan(at('seated_calf_raise', 0, 'right', 'foot', j.heel)[1] + 0.04);
    expect(at('seated_calf_raise', t, 'right', 'foot', j.ball)[1]).toBeCloseTo(at('seated_calf_raise', 0, 'right', 'foot', j.ball)[1], 3);
    expect(at('seated_calf_raise', t, 'right', 'thigh', j.knee)[1]).toBeGreaterThan(at('seated_calf_raise', 0, 'right', 'thigh', j.knee)[1] + 0.02);
    expect(at('seated_calf_raise', t, 'right', 'torso', [0, 1.4, 0])).toEqual(at('seated_calf_raise', 0, 'right', 'torso', [0, 1.4, 0]));
  });

  test('sit to stand: the feet stay put, the head ends at standing height, and the body leans forward on the way', () => {
    const j = rig.joints.r;
    const feet = [0, 0.22, 0.48].map((t) => at('sit_to_stand', t, 'right', 'foot', j.ball));
    for (const f of feet) for (let a = 0; a < 3; a++) expect(f[a]).toBeCloseTo(feet[0][a], 3);
    const head = (t: number) => at('sit_to_stand', t, 'right', 'torso', [0, 1.6, 0]);
    expect(head(0.48)[1]).toBeCloseTo(1.6, 1);
    expect(head(0)[1]).toBeLessThan(head(0.48)[1] - 0.3);
    expect(head(0.22)[2]).toBeGreaterThan(head(0)[2] + 0.15);
  });

  test('heel walk: the lowest heel is on the floor all the way, and the legs take turns going forward', () => {
    for (let i = 0; i <= 20; i++) {
      const { pieces } = legTransforms(LEG_MOVEMENTS.heel_walk, i / 20, 'right', sex);
      const heels = (['r', 'l'] as const).map((l) => apply(pieces[`foot_${l}`], rig.joints[l].heel)[1]);
      const balls = (['r', 'l'] as const).map((l) => apply(pieces[`foot_${l}`], rig.joints[l].ball)[1]);
      expect(Math.min(...heels, ...balls)).toBeCloseTo(floor, 3);
      expect(Math.min(...heels)).toBeLessThan(Math.min(...balls)); // on the heels: toes are up
    }
    const z = (t: number, l: LegSide) => at('heel_walk', t, 'right', 'foot', rig.joints[l].heel, l)[2];
    expect(z(0, 'r')).toBeGreaterThan(z(0, 'l'));
    expect(z(0.5, 'l')).toBeGreaterThan(z(0.5, 'r'));
  });

  test('side bend: the upper body bends to the right and then to the left, and the legs stay still', () => {
    const head = (t: number) => at('standing_side_bend', t, 'right', 'torso', [0, 1.6, 0]);
    expect(head(0.25)[0]).toBeLessThan(-0.15);
    expect(head(0.75)[0]).toBeGreaterThan(0.15);
    expect(at('standing_side_bend', 0.25, 'right', 'shank', rig.joints.r.knee)).toEqual(at('standing_side_bend', 0, 'right', 'shank', rig.joints.r.knee));
  });

  test('the resisting hand pushes against the movement', () => {
    for (const [id, part] of [['seated_turn_in', 'ball'], ['seated_turn_out', 'ball'], ['sole_in_against_hand', 'sole'], ['sole_out_against_hand', 'sole'], ['seated_leg_turn_out', 'knee']] as const) {
      const push = resistArrow(LEG_MOVEMENTS[id], farTime(LEG_MOVEMENTS[id]), 'right', sex)!.direction[0];
      // turn in and sole in push outward (-x on the right); turn out, sole out and the thigh turn push inward
      expect([id, part, Math.sign(push)]).toEqual([id, part, id === 'seated_turn_in' || id === 'sole_in_against_hand' ? -1 : 1]);
    }
    expect(resistArrow(LEG_MOVEMENTS.toe_curl, 0.4, 'right', sex)).toBeNull();
  });

  test('the seat is under the thighs', () => {
    const { centre, size } = seatBox('right', sex);
    const hip = at('seated_knee_lift', 0, 'right', 'thigh', rig.joints.r.hip);
    expect(centre[1]).toBeLessThan(hip[1]);
    expect(size.every((v) => v > 0)).toBe(true);
  });

  const withPack = packExists(sex) ? test : test.skip;
  withPack('the pieces hold every triangle once; hands and arms stay with the upper body', () => {
    const parts = softTissueParts(sex);
    const total = parts.reduce((n, p) => n + p.triCount.reduce((a, b) => a + b, 0), 0);
    const pieceOf = legPieceLookup(sex);
    const counted = parts.reduce((n, p) => n + p.names.reduce((a, _name, i) => a + p.triCount[i], 0), 0);
    expect(counted).toBe(total);
    for (const p of parts) {
      for (let i = 0; i < p.names.length; i++) {
        const lo = p.bounds[i * 6] * p.mesh.matrixWorld.elements[0] + p.mesh.matrixWorld.elements[12];
        const hi = p.bounds[i * 6 + 3] * p.mesh.matrixWorld.elements[0] + p.mesh.matrixWorld.elements[12];
        const midY = ((p.bounds[i * 6 + 1] + p.bounds[i * 6 + 4]) / 2) * p.mesh.matrixWorld.elements[5] + p.mesh.matrixWorld.elements[13];
        if (Math.abs((lo + hi) / 2) > 0.19 && midY < 1.3) expect([p.names[i], pieceOf(p.names[i])]).toEqual([p.names[i], 'torso']);
      }
    }
    // the real builder on the real data (three.js objects without a renderer)
    const THREE = require('three') as typeof import('three');
    const fake = parts.map((p) => {
      const geometry = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3), 3));
      const mesh = new THREE.Mesh(geometry);
      return { ...p, mesh };
    });
    const built = buildLegSegments({ parts: fake as never }, 'muscle', sex, new Set([parts[0].names[0]]));
    expect(built.triangles).toBe(total);
    expect(Object.keys(built.groups).sort()).toEqual([...PIECES].sort());
    built.dispose();
  });
});
