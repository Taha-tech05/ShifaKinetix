// The rigid pieces of the leg and lower-back movement pictures. No React or GL, so it can be tested. As in segmentBuild.ts, the
// pack is not changed: each piece is a new mesh that shares the pack's vertex buffers and has its own index list.
import * as THREE from 'three';
import { legPieceLookup, legRigFor, PIECES } from '../../movement/legPose';
import type { Piece } from '../../movement/legPose';
import type { Sex } from '../../movement/rig';
import { splitIndicesTagged } from '../../movement/split';
import { layerVisible } from '../../regions/select';
import type { BodyLayer } from '../../regions/types';
import type { LoadedPack } from '../../screens/model3d/loadPack';
import { fadeMaterial } from './segmentBuild';
import { createBodyMaterial } from './viewerSetup';

/**
 * Joint tissue in the pack's muscle layers (ligaments, capsules, menisci, membranes, fascia). In the moving leg these pale parts
 * look like a skeleton showing through, so the picture leaves them out. Muscles and tendons stay. A presentation choice only.
 */
const JOINT_TISSUE = /ligament|capsule|menisc|fascia|patellar_retinacul|bursa|aponeuro|membrane|disc|labrum|cartilage|sheath|septum|tract|plica/i;
/** Never a structure that may be involved (it is highlighted), and never a muscle whose name holds one of those words. */
export const hiddenInLegPicture = (meshName: string, tinted: ReadonlySet<string>): boolean =>
  !tinted.has(meshName) && !/tensor/i.test(meshName) && JOINT_TISSUE.test(meshName);

const LEG_PIECE = /^(thigh|shank|foot|toes)_(r|l)$/;

/**
 * Cut a leg piece at the knee and the ankle. The pieces are rigid, so a tendon or muscle that crosses a joint would stay straight
 * and stick out when the joint bends. For the picture, each triangle follows the part of the leg it lies on (by its height in the
 * standing model). Pieces that are not part of a leg are returned unchanged.
 */
export function cutAtJoints(piece: Piece, index: Uint32Array, heightOf: (vertex: number) => number, forwardOf: (vertex: number) => number,
  joints: { knee: readonly number[]; ankle: readonly number[]; ball: readonly number[] }): Map<Piece, Uint32Array> {
  const found = LEG_PIECE.exec(piece);
  if (!found) return new Map([[piece, index]]);
  const [, part, side] = found;
  const sorted = new Map<Piece, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const y = (heightOf(index[i]) + heightOf(index[i + 1]) + heightOf(index[i + 2])) / 3;
    // a long toe tendon's part behind the ball of the foot stays with the foot: only what lies in front of it curls with the toes
    const curls = part === 'toes' && (forwardOf(index[i]) + forwardOf(index[i + 1]) + forwardOf(index[i + 2])) / 3 > joints.ball[2];
    const to = (y > joints.knee[1] ? `thigh_${side}` : y > joints.ankle[1] ? `shank_${side}` : curls ? piece : `foot_${side}`) as Piece;
    let list = sorted.get(to);
    if (!list) sorted.set(to, (list = []));
    list.push(index[i], index[i + 1], index[i + 2]);
  }
  return new Map([...sorted].map(([to, list]) => [to, Uint32Array.from(list)]));
}

export interface LegBody {
  root: THREE.Group;
  groups: Record<Piece, THREE.Group>;
  triangles: number;
  dispose: () => void;
}

/** `tinted`: the mesh names of the structures that may be involved; they share one tinted material. `forPicture`: leave out the
 * legs' joint tissue and cut what crosses the knee or ankle. Without it every triangle stays with its mesh's piece. */
export function buildLegSegments(pack: Pick<LoadedPack, 'parts'>, layer: BodyLayer, sex: Sex, tinted: ReadonlySet<string> = new Set(),
  forPicture = false): LegBody {
  const joints = legRigFor(sex).joints;
  const pieceOf = legPieceLookup(sex);
  const root = new THREE.Group();
  const groups = {} as Record<Piece, THREE.Group>;
  for (const name of PIECES) {
    groups[name] = new THREE.Group();
    groups[name].matrixAutoUpdate = false;
    root.add(groups[name]);
  }
  const base = createBodyMaterial();
  const tint = createBodyMaterial();
  fadeMaterial(tint, 1, 0);
  const geometries: THREE.BufferGeometry[] = [];
  let triangles = 0;
  for (const part of pack.parts) {
    if (!layerVisible(part.layer, layer)) continue;
    const pieces = splitIndicesTagged<Piece>({ names: part.names, triStart: part.triStart, triCount: part.triCount, indices: part.indices },
      pieceOf, (n) => (tinted.has(n) ? 'tint' : forPicture && layer === 'muscle' && hiddenInLegPicture(n, tinted) ? 'joint' : null));
    const source = part.mesh.geometry;
    const positions = source.getAttribute('position');
    const heightOf = (v: number) => part.mesh.position.y + part.mesh.scale.y * positions.getY(v);
    const forwardOf = (v: number) => part.mesh.position.z + part.mesh.scale.z * positions.getZ(v);
    for (const piece of pieces) {
      // only on the legs: the same kind of tissue covers the top of the head and holds the trunk together
      if (piece.tag === 'joint' && LEG_PIECE.test(piece.group)) continue;
      const side = piece.group.endsWith('_l') ? joints.l : joints.r;
      const cut = forPicture ? cutAtJoints(piece.group, piece.index, heightOf, forwardOf, side) : new Map([[piece.group, piece.index]]);
      for (const [group, index] of cut) {
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'color']) g.setAttribute(name, source.getAttribute(name));
        g.setIndex(new THREE.BufferAttribute(index, 1));
        g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(3));
        geometries.push(g);
        const mesh = new THREE.Mesh(g, piece.tag === 'tint' ? tint : base);
        mesh.position.copy(part.mesh.position);
        mesh.scale.copy(part.mesh.scale);
        mesh.frustumCulled = false;
        groups[group].add(mesh);
        triangles += index.length / 3;
      }
    }
  }
  return {
    root, groups, triangles,
    // the vertex buffers belong to the pack: only what was made here is released
    dispose: () => { geometries.forEach((g) => g.dispose()); base.dispose(); tint.dispose(); },
  };
}
