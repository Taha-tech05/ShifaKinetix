// Phase 7 recon (read-only): landmark heights/extents in the ORIGINAL (male) model and in v3.
const path = require('path'); const G = require('./glb.cjs'); const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const load = (f) => { const r = G.readGlb(path.join(root, f)); r.W = G.worldMatrices(r.json); return r; };
const A = load('input/model.glb'), B = load('output/model-female-v3.glb');
const nameOf = (r, ni) => r.json.meshes[r.json.nodes[ni].mesh].name;
const bbox = (r, re) => { const S = X.collect(r.json, r.bin, r.W, (ni, nm) => re.test(nm)); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < S.n; i++) for (let k = 0; k < 3; k++) { const v = S.P3[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } return { n: S.n, lo, hi, S }; };
const f = (v) => v.map(t => t.toFixed(3)).join(' ');
for (const [lab, re] of [['ribs', /_rib\./], ['rib1 L', /^1st_rib\.l/], ['rib12 L', /^12th_rib\.l/], ['rib7 L', /^7th_rib\.l/], ['sternum', /^Sternum/], ['manubrium', /^Manubrium/], ['xiphoid', /^Xiphoid/], ['costal cart', /Costal_cartilage|costal_cartilage/i], ['femur L', /^Femur\.l/], ['femur R', /^Femur\.r/], ['tibia L', /^Tibia\.l/], ['patella L', /^Patella\.l/], ['hip bone L', /^Hip_bone\.l/], ['sacrum', /^Sacrum/], ['pubic symph', /^Pubic_symphysis/], ['fascia lata L', /^Fascia_lata\.l/], ['fascia lata R', /^Fascia_lata\.r/], ['vertebrae T', /Thoracic_vertebra|^T\d+/]]) {
  const a = bbox(A, re), b = bbox(B, re); if (!a.n) { console.log(lab.padEnd(14), 'none'); continue; }
  console.log(lab.padEnd(14), String(a.n).padStart(7), 'orig lo', f(a.lo), 'hi', f(a.hi), '| v3 lo', f(b.lo), 'hi', f(b.hi));
}
// names of cartilages / vertebrae to learn the naming
const names = new Set(); A.json.nodes.forEach((n, i) => { if (n.mesh != null) { const m = nameOf(A, i); if (/cartilage|vertebra|Sternum|Manubr|Xiphoid|Fibula|Calcaneus|Talus/i.test(m)) names.add(m.replace(/_Generated.*|_Cone.*|_Plane.*/, '')); } });
console.log([...names].slice(0, 120).join('\n'));
