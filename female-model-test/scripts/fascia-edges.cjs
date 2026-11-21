// Phase 7 QA: edge-length distortion of Fascia_lata in written GLBs: new edge length / (s * original edge length).
// usage: node scripts/fascia-edges.cjs a.glb [b.glb ...]   (run from female-model-test/)
const path = require('path'); const G = require('./glb.cjs');
const root = path.join(__dirname, '..');
const S = 1628.5 / 1756.2;
const A = G.readGlb(path.join(root, 'input/model.glb'));
const idxOf = (json, bin, acc) => { const a = json.accessors[acc], bv = json.bufferViews[a.bufferView], sz = a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1, st = bv.byteStride || sz, s0 = (bv.byteOffset || 0) + (a.byteOffset || 0), o = new Uint32Array(a.count); for (let i = 0; i < a.count; i++) { const p = s0 + i * st; o[i] = sz === 4 ? bin.readUInt32LE(p) : sz === 2 ? bin.readUInt16LE(p) : bin.readUInt8(p); } return o; };
for (const f of process.argv.slice(2)) {
  const B = G.readGlb(path.resolve(f)); const W = G.worldMatrices(A.json);
  const all = [];
  A.json.nodes.forEach((n, ni) => {
    if (n.mesh == null || !/^Fascia_lata\./.test(A.json.meshes[n.mesh].name)) return;
    const pa = A.json.meshes[n.mesh].primitives[0], pb = B.json.meshes[B.json.nodes[ni].mesh].primitives[0];
    const P0 = G.readVec3(A.json, A.bin, pa.attributes.POSITION), P1 = G.readVec3(B.json, B.bin, pb.attributes.POSITION), I = idxOf(A.json, A.bin, pa.indices);
    const M = W[ni];
    const w = (P, i) => [M[0] * P[i * 3] + M[4] * P[i * 3 + 1] + M[8] * P[i * 3 + 2], M[1] * P[i * 3] + M[5] * P[i * 3 + 1] + M[9] * P[i * 3 + 2], M[2] * P[i * 3] + M[6] * P[i * 3 + 1] + M[10] * P[i * 3 + 2]];
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
      const u = I[t + e], v = I[t + (e + 1) % 3], a0 = w(P0, u), b0 = w(P0, v), a1 = w(P1, u), b1 = w(P1, v);
      const l0 = Math.hypot(a0[0] - b0[0], a0[1] - b0[1], a0[2] - b0[2]); if (l0 < 1e-4) continue;
      all.push(Math.hypot(a1[0] - b1[0], a1[1] - b1[1], a1[2] - b1[2]) / (S * l0));
    }
  });
  all.sort((x, y) => x - y); const q = (p) => all[Math.min(all.length - 1, Math.floor(p * all.length))];
  console.log(`${path.basename(f).padEnd(30)} edges ${all.length}: min ${all[0].toFixed(3)} p0.1 ${q(0.001).toFixed(3)} p1 ${q(0.01).toFixed(3)} median ${q(0.5).toFixed(3)} p99 ${q(0.99).toFixed(3)} p99.9 ${q(0.999).toFixed(3)} max ${all[all.length - 1].toFixed(3)}; share outside 0.85-1.15: ${(100 * all.filter(v => v < 0.85 || v > 1.15).length / all.length).toFixed(2)} %`);
}
