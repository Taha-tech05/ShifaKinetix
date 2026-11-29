// Measures the trace snapping on the real body packs. Rays on an even grid from the front and from the back; the first soft-tissue
// surface each ray meets is one sample. These are NOT finger taps, and say nothing about whether a label is anatomically right.
import fs from 'node:fs';
import path from 'node:path';
import { pickPack } from '../../src/screens/model3d/pick';
import type { PackPart } from '../../src/screens/model3d/pick';
import type { BodySex, Point3D } from '../../src/regions/types';

const PACKS: Record<BodySex, string> = { male: 'body-lite', female: 'body-lite-female' };
const dir = path.join(__dirname, '..', '..', 'assets', 'models', 'pack');

export const packExists = (sex: BodySex) => ['json', 'bin'].every((ext) => fs.existsSync(path.join(dir, `${PACKS[sex]}.${ext}`)));

/** The soft-tissue parts of a pack, in model coordinates, ready for the app's own picker. */
export function softTissueParts(sex: BodySex): PackPart[] {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${PACKS[sex]}.json`), 'utf8'));
  const file = fs.readFileSync(path.join(dir, `${PACKS[sex]}.bin`));
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  return meta.parts.filter((m: any) => m.layer === 'superficial' || m.layer === 'deep').map((m: any): PackPart => ({
    mesh: { visible: true, name: m.key,
      matrixWorld: { elements: [m.half[0], 0, 0, 0, 0, m.half[1], 0, 0, 0, 0, m.half[2], 0, m.center[0], m.center[1], m.center[2], 1] } },
    layer: m.layer, region: m.region, names: m.meshes.map((e: any[]) => e[0]),
    vStart: Int32Array.from(m.meshes, (e: any[]) => e[1]), vCount: Int32Array.from(m.meshes, (e: any[]) => e[2]),
    triStart: Int32Array.from(m.meshes, (e: any[]) => e[3]), triCount: Int32Array.from(m.meshes, (e: any[]) => e[4]),
    bounds: Float32Array.from(m.meshes.flatMap((e: any[]) => e.slice(5))),
    positions: new Int16Array(data, m.pos, m.vCount * 3), indices: new Uint32Array(data, m.idx, m.iCount), originalColors: new Uint8Array(0),
  }));
}

export interface Sample { point: Point3D; mesh: string }

/** The first surface met by each ray of an even grid (`step` metres) looking at the body from the front or from the back. */
export function surfaceSamples(parts: PackPart[], view: 'front' | 'back', step: number): Sample[] {
  const dz = view === 'front' ? -1 : 1; // the body faces +z
  const found: Sample[] = [];
  for (let i = 0; i * step <= 1.8; i++) {
    for (let j = 0; j * step <= 2.0; j++) {
      const origin = [-0.9 + i * step, j * step, -3 * dz];
      const hit = pickPack(parts, origin, [0, 0, dz])[0];
      if (hit) found.push({ point: { x: origin[0], y: origin[1], z: origin[2] + dz * hit.distance }, mesh: hit.name });
    }
  }
  return found;
}
