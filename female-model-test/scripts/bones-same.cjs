// Phase 8 check: are all bone-material primitives (POSITION and NORMAL) byte-identical between two GLBs? usage: node scripts/bones-same.cjs a.glb b.glb
const G = require('./glb.cjs');
const A = G.readGlb(process.argv[2]), B = G.readGlb(process.argv[3]);
const mats = A.json.materials.map(m => m.name);
const bone = new Set(['Bone', 'Cartilage', 'Cartilage.001', 'Cartilage.002', 'Suture', 'Teeth']);
let nb = 0, diffB = 0, ns = 0, diffS = 0, maxS = 0, maxB = 0;
A.json.nodes.forEach((n, ni) => {
  if (n.mesh == null) return;
  A.json.meshes[n.mesh].primitives.forEach((pa, pi) => {
    const pb = B.json.meshes[B.json.nodes[ni].mesh].primitives[pi], isB = bone.has(mats[pa.material]);
    for (const k of ['POSITION', 'NORMAL']) {
      const x = G.readVec3(A.json, A.bin, pa.attributes[k]), y = G.readVec3(B.json, B.bin, pb.attributes[k]);
      let d = 0; for (let i = 0; i < x.length; i++) { const e = Math.abs(x[i] - y[i]); if (e > d) d = e; }
      if (isB) { nb++; if (d > 0) diffB++; if (d > maxB) maxB = d; } else { ns++; if (d > 1e-7) diffS++; if (k === 'POSITION' && d > maxS) maxS = d; }
    }
  });
});
console.log(`bone-material accessors (POSITION + NORMAL): ${nb}; differing between the two files: ${diffB} (max difference ${maxB})`);
console.log(`soft-tissue accessors: ${ns}; differing: ${diffS} (max local POSITION change ${(maxS * 1000).toFixed(2)} mm)`);
