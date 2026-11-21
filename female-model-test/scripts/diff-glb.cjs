// Phase 7: per-mesh vertex displacement between two GLBs (same structure). usage: node scripts/diff-glb.cjs a.glb b.glb [topN]
const path = require('path'); const G = require('./glb.cjs');
const [fa, fb] = [process.argv[2], process.argv[3]], topN = +(process.argv[4] || 12);
const A = G.readGlb(path.resolve(fa)), B = G.readGlb(path.resolve(fb));
const W = G.worldMatrices(A.json); const res = [];
A.json.nodes.forEach((n, ni) => {
  if (n.mesh == null) return; const M = W[ni]; let mx = 0, sum = 0, cnt = 0;
  A.json.meshes[n.mesh].primitives.forEach((pa, pi) => {
    const pb = B.json.meshes[B.json.nodes[ni].mesh].primitives[pi];
    const P0 = G.readVec3(A.json, A.bin, pa.attributes.POSITION), P1 = G.readVec3(B.json, B.bin, pb.attributes.POSITION);
    for (let i = 0; i < P0.length; i += 3) { const dx = P1[i] - P0[i], dy = P1[i + 1] - P0[i + 1], dz = P1[i + 2] - P0[i + 2]; const d = Math.hypot(M[0] * dx + M[4] * dy + M[8] * dz, M[1] * dx + M[5] * dy + M[9] * dz, M[2] * dx + M[6] * dy + M[10] * dz); if (d > mx) mx = d; sum += d; cnt++; }
  });
  res.push({ name: A.json.meshes[n.mesh].name.replace(/_Generated.*|_Cube.*|_Plane.*|_Cone.*/, ''), mx: mx * 1000, mean: sum / cnt * 1000 });
});
res.sort((x, y) => y.mx - x.mx);
const changed = (t) => res.filter(r => r.mx > t).length;
console.log(`${path.basename(fa)} vs ${path.basename(fb)}: meshes with max displacement > 0.01 mm: ${changed(0.01)}, > 1 mm: ${changed(1)}, > 5 mm: ${changed(5)} of ${res.length}`);
res.slice(0, topN).forEach(r => console.log('  ' + r.name.padEnd(50) + r.mx.toFixed(2).padStart(8) + ' mm max  ' + r.mean.toFixed(2).padStart(7) + ' mean'));
