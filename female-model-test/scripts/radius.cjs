const G = require('./glb.cjs'), X = require('./geom.cjs');
const { json, bin } = G.readGlb('input/model.glb'); const W = G.worldMatrices(json);
const mats = json.materials.map(m => m.name); const rows = [];
json.nodes.forEach((n, ni) => {
  const mesh = json.meshes[n.mesh]; const pts = [];
  for (const p of mesh.primitives) { if (mats[p.material] !== 'Muscles.001') continue; const pos = G.readVec3(json, bin, p.attributes.POSITION); for (let i = 0; i < pos.length / 3; i++) { const w = G.xformPoint(W[ni], pos[i*3], pos[i*3+1], pos[i*3+2]); pts.push(...w); } }
  if (pts.length < 30) return; const m = pts.length / 3; const { axis, mean } = X.principalAxis(pts, m);
  let rmax = 0, tmin = 1e9, tmax = -1e9; const rs = [];
  for (let i = 0; i < m; i++) { const d = [0,1,2].map(k => pts[i*3+k] - mean[k]); const s = d[0]*axis[0]+d[1]*axis[1]+d[2]*axis[2]; const r = Math.hypot(d[0]-s*axis[0], d[1]-s*axis[1], d[2]-s*axis[2]); if (r > rmax) rmax = r; tmin = Math.min(tmin, s); tmax = Math.max(tmax, s); rs.push(r); }
  rs.sort((a,b)=>a-b); rows.push({ name: mesh.name.replace(/_Generated.*|_grp.*|_Cube.*|_Plane.*/, ''), rmax, r95: rs[Math.floor(m*0.95)], len: tmax - tmin });
});
rows.sort((a,b)=>b.r95-a.r95);
console.log('r95 (95th pct perpendicular distance, mm) percentiles 50/75/90/95:', [0.5,0.75,0.9,0.95].map(f => (rows[Math.floor((1-f)*rows.length)].r95*1000).toFixed(0)).join(' '));
for (const T of [0.03,0.04,0.05,0.06]) console.log('r95 >', T*1000, 'mm:', rows.filter(r=>r.r95>T).length, 'of', rows.length);
rows.slice(0, 45).forEach(r => console.log(r.name.padEnd(46), 'r95', (r.r95*1000).toFixed(0), 'rmax', (r.rmax*1000).toFixed(0), 'len', (r.len*1000).toFixed(0)));
