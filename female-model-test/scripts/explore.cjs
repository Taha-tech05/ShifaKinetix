const { readGlb, worldMatrices, readVec3, xformPoint } = require('./glb.cjs');
const regionMap = require('../input/regionMap.json');
const { json, bin } = readGlb('input/model.glb');
const W = worldMatrices(json);
const san = (n) => n.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '');
const rows = [];
const all = [1e9,1e9,1e9,-1e9,-1e9,-1e9];
json.nodes.forEach((n, ni) => {
  if (n.mesh == null) return;
  const m = json.meshes[n.mesh];
  m.primitives.forEach((p, pi) => {
    const a = json.accessors[p.attributes.POSITION];
    const mn = xformPoint(W[ni], ...a.min), mx = xformPoint(W[ni], ...a.max);
    // exact AABB from the 8 corners
    const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9];
    for (let c = 0; c < 8; c++) { const q = xformPoint(W[ni], c&1?a.max[0]:a.min[0], c&2?a.max[1]:a.min[1], c&4?a.max[2]:a.min[2]); for (let k=0;k<3;k++){lo[k]=Math.min(lo[k],q[k]);hi[k]=Math.max(hi[k],q[k]);} }
    for (let k=0;k<3;k++){all[k]=Math.min(all[k],lo[k]);all[k+3]=Math.max(all[k+3],hi[k]);}
    const name = san(m.name) + (m.primitives.length > 1 ? '_' + (pi + 1) : '');
    rows.push({ ni, pi, name, region: regionMap[name] || 'unmapped', mat: json.materials[p.material].name, lo, hi, nv: a.count });
  });
});
console.log('world AABB', all.map(v=>+v.toFixed(3)));
const regs = {}; rows.forEach(r => regs[r.region] = (regs[r.region]||0)+1); console.log(regs);
console.log('node0 TRS', json.nodes[0].rotation, json.nodes[0].translation, json.nodes[0].scale);
const sh = rows.filter(r => r.region === 'shoulder');
for (const r of sh) console.log(r.name.padEnd(62), r.mat.padEnd(14), r.nv, r.lo.map(v=>v.toFixed(2)).join(','), '|', r.hi.map(v=>v.toFixed(2)).join(','));
