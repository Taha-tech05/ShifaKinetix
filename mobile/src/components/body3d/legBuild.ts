// The rigid pieces of the leg and lower-back movement pictures. No React or GL, so it can be tested. As in segmentBuild.ts, the
// pack is not changed: each piece is a new mesh that shares the pack's vertex buffers and has its own index list.
import * as THREE from 'three';
import { legPieceLookup, PIECES } from '../../movement/legPose';
import type { Piece } from '../../movement/legPose';
import type { Sex } from '../../movement/rig';
import { splitIndicesTagged } from '../../movement/split';
import { layerVisible } from '../../regions/select';
import type { BodyLayer } from '../../regions/types';
import type { LoadedPack } from '../../screens/model3d/loadPack';
import { fadeMaterial } from './segmentBuild';
import { createBodyMaterial } from './viewerSetup';

export interface LegBody {
  root: THREE.Group;
  groups: Record<Piece, THREE.Group>;
  triangles: number;
  dispose: () => void;
}

/** `tinted`: the mesh names of the structures that may be involved; they share one tinted material. */
export function buildLegSegments(pack: Pick<LoadedPack, 'parts'>, layer: BodyLayer, sex: Sex, tinted: ReadonlySet<string> = new Set()): LegBody {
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
      pieceOf, (n) => (tinted.has(n) ? 'tint' : null));
    const source = part.mesh.geometry;
    for (const piece of pieces) {
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) g.setAttribute(name, source.getAttribute(name));
      g.setIndex(new THREE.BufferAttribute(piece.index, 1));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(3));
      geometries.push(g);
      const mesh = new THREE.Mesh(g, piece.tag ? tint : base);
      mesh.position.copy(part.mesh.position);
      mesh.scale.copy(part.mesh.scale);
      mesh.frustumCulled = false;
      groups[piece.group].add(mesh);
      triangles += piece.triangles;
    }
  }
  return {
    root, groups, triangles,
    // the vertex buffers belong to the pack: only what was made here is released
    dispose: () => { geometries.forEach((g) => g.dispose()); base.dispose(); tint.dispose(); },
  };
}
