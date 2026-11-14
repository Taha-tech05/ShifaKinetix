const { readGlb, worldMatrices, readVec3, xformPoint } = require('./glb.cjs');
const regionMap = require('../input/regionMap.json');
const { json, bin } = readGlb('input/model.glb');
const W = worldMatrices(json);
const san = (n) => n.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '');
const reg = {};
const pick = {};
json.nodes.forEach((n, ni) => {
  const m = json.meshes[n.mesh];
  m.primitives.forEach((p, pi) => {
    const name = san(m.name) + (m.primitives.length > 1 ? '_' + (pi + 1) : '');
    const r = regionMap[name] || 'unmapped';
    const a = json.accessors[p.attributes.POSITION];
    const R = reg[r] = reg[r] || { lo: [1e9,1e9,1e9], hi: [-1e9,-1e9,-1e9], n: 0 };
    for (let c = 0; c < 8; c++) { const q = xformPoint(W[ni], c&1?a.max[0]:a.min[0], c&2?a.max[1]:a.min[1], c&4?a.max[2]:a.min[2]); for (let k=0;k<3;k++){R.lo[k]=Math.min(R.lo[k],q[k]);R.hi[k]=Math.max(R.hi[k],q[k]);} }
    R.n++;
    if (/^(Hip_bone|Femur|Humerus|Sacrum|Sternum|Mandible|Skull|Calcaneus|Talus|Patella|Radius|Ulna|Tibia)/i.test(m.name)) {
      const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
      for (let c = 0; c < 8; c++) { const q = xformPoint(W[ni], c&1?a.max[0]:a.min[0], c&2?a.max[1]:a.min[1], c&4?a.max[2]:a.min[2]); for (let k=0;k<3;k++){lo[k]=Math.min(lo[k],q[k]);hi[k]=Math.max(hi[k],q[k]);} }
      (pick[m.name.split('_')[0]] = pick[m.name.split('_')[0]] || []).push(lo.map(v=>+v.toFixed(3)).join(',')+' | '+hi.map(v=>+v.toFixed(3)).join(','));
    }
  });
});
for (const [k,v] of Object.entries(reg)) console.log(k.padEnd(22), String(v.n).padStart(4), v.lo.map(x=>x.toFixed(3)).join(','), '|', v.hi.map(x=>x.toFixed(3)).join(','));
for (const [k,v] of Object.entries(pick)) console.log(k, [...new Set(v)].slice(0,2));
console.log(json.nodes.map(n=>JSON.stringify([n.scale||null, n.translation||null])).filter((v,i,a)=>a.indexOf(v)===i).slice(0,5));
