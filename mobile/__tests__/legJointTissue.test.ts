// The moving leg leaves out joint tissue (it looked like a skeleton showing through). Muscles, and anything highlighted as
// possibly involved, always stay.
import { cutAtJoints, hiddenInLegPicture } from '../src/components/body3d/legBuild';

const none = new Set<string>();

test.each(['Anterior_cruciate_ligamentl', 'Articular_capsule_of_knee_jointr', 'Medial_meniscusl', 'Fascia_latal', 'Interosseous_membrane_of_legl', 'Lateral_patellar_retinaculuml'])(
  '%s is left out', (name) => expect(hiddenInLegPicture(name, none)).toBe(true));

test.each(['Tensor_fasciae_latael', 'Rectus_femorisr', 'Soleusl', 'Calcaneal_tendonr', 'Vastus_medialisl', 'Superior_extensor_retinaculuml'])(
  '%s stays', (name) => expect(hiddenInLegPicture(name, none)).toBe(false));

test('a highlighted structure is never left out, also when it is a ligament', () => {
  expect(hiddenInLegPicture('Anterior_cruciate_ligamentl', new Set(['Anterior_cruciate_ligamentl']))).toBe(false);
});

test('a leg piece that crosses the knee or ankle is cut there; the trunk and head are left whole', () => {
  const joints = { knee: [0, 0.44, 0], ankle: [0, 0.08, 0], ball: [0, 0.02, 0.12] };
  // three triangles at thigh, shank and foot height, and one in front of the ball
  const heights = [0.6, 0.6, 0.6, 0.3, 0.3, 0.3, 0.04, 0.04, 0.04, 0.02, 0.02, 0.02];
  const forward = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.2, 0.2];
  const index = Uint32Array.from(heights.keys());
  const cut = (piece: never) => [...cutAtJoints(piece, index, (v) => heights[v], (v) => forward[v], joints)].map(([k, v]) => [k, v.length / 3]);
  expect(cut('thigh_r' as never)).toEqual([['thigh_r', 1], ['shank_r', 1], ['foot_r', 2]]);
  expect(cut('toes_l' as never)).toEqual([['thigh_l', 1], ['shank_l', 1], ['foot_l', 1], ['toes_l', 1]]);
  expect(cut('torso' as never)).toEqual([['torso', 4]]);
});
