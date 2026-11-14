// Phase 7 diagnostic (read-only): why do gluteus medius / rib muscles end up inside bone in a candidate?
// For every belly vertex that is inside bone in the candidate, compare its displacement with its ORIGINAL nearest bone vertex's displacement.
// usage: node scripts/diag-glut.cjs output/model-female-v3.glb "<muscle regex>"
const path = require('path'); const G = require('./glb.cjs'); const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const A = G.readGlb(path.join(root, 'input/model.glb')), B = G.readGlb(path.resolve(process.argv[2]));
const re = new RegExp(process.argv[3] || '^Gluteus_medius');
const W = G.worldMatrices(A.json);
const bone = (ni, nm, mat) => X.BONE_MATS.has(mat);
const bA = X.collect(A.json, A.bin, W, bone), bB = X.collect(B.json, B.bin, W, bone);
const mus = (ni, nm, mat) => mat === 'Muscles.001' && re.test(nm);
const mA = X.collect(A.json, A.bin, W, mus), mB = X.collect(B.json, B.bin, W, mus);
const nameOf = (ni) => A.json.meshes[A.json.nodes[ni].mesh].name;
const gA = X.makeGrid(bA.P3, bA.n, bA.ids), gB = X.makeGrid(bB.P3, bB.n, bB.ids);
const by = {};
for (let i = 0; i < mA.n; i += 3) {
  const nm = nameOf(mA.ids[i]).replace(/_Generated.*|_Cube.*|_Plane.*/, '');
  const x = mB.P3[i * 3], y = mB.P3[i * 3 + 1], z = mB.P3[i * 3 + 2];
  const r = X.nearest(gB, x, y, z, 4); if (r.i < 0 || r.d > 0.015) continue;
  const d = (x - bB.P3[r.i * 3]) * bB.N3[r.i * 3] + (y - bB.P3[r.i * 3 + 1]) * bB.N3[r.i * 3 + 1] + (z - bB.P3[r.i * 3 + 2]) * bB.N3[r.i * 3 + 2];
  const o = by[nm] || (by[nm] = { n: 0, ins: 0, rel: [0, 0, 0], depth: 0, yLo: 9, yHi: -9, grp: {} }); o.n++;
  if (d >= -0.0005) continue;
  const q = X.nearest(gA, mA.P3[i * 3], mA.P3[i * 3 + 1], mA.P3[i * 3 + 2], 8); // original nearest bone vertex
  if (q.i < 0) continue;
  o.ins++; o.depth += -d; if (y < o.yLo) o.yLo = y; if (y > o.yHi) o.yHi = y;
  // displacement of the muscle vertex minus displacement of the bone vertex it originally touched (candidate - original)
  for (let k = 0; k < 3; k++) o.rel[k] += (mB.P3[i * 3 + k] - mA.P3[i * 3 + k]) - (bB.P3[q.i * 3 + k] - bA.P3[q.i * 3 + k]);
  const bn = nameOf(bA.ids[q.i]).replace(/_Generated.*|_Cone.*|_Plane.*|_Cube.*/, ''); o.grp[bn] = (o.grp[bn] || 0) + 1;
}
for (const [nm, o] of Object.entries(by)) { if (!o.ins) continue;
  console.log(`${nm.padEnd(40)} inside ${o.ins}/${o.n} (${(100 * o.ins / o.n).toFixed(1)}%) mean depth ${(1000 * o.depth / o.ins).toFixed(2)} mm, y ${o.yLo.toFixed(3)}..${o.yHi.toFixed(3)}; muscle moves RELATIVE to its bone by (mm) x ${(1000 * o.rel[0] / o.ins).toFixed(2)} y ${(1000 * o.rel[1] / o.ins).toFixed(2)} z ${(1000 * o.rel[2] / o.ins).toFixed(2)}; bones: ${Object.entries(o.grp).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e.join(':')).join(', ')}`);
}
