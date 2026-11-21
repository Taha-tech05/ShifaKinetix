// Phase 8: soft-tissue cross-sections of a GLB at fixed heights (breadth = x extent, depth = z extent, convex-hull perimeter), measured on the WRITTEN file.
// Female-model heights are s x the original-frame heights, so each model is cut at the same relative height.
// usage: node scripts/sections.cjs a.glb [b.glb ...]            -> table + ratios to the male at the fixed heights
//        node scripts/sections.cjs --profile a.glb               -> breadth/depth/perimeter every 2 cm (original-frame heights) for tuning
const path = require('path'); const G = require('./glb.cjs'); const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const PR = JSON.parse(require('fs').readFileSync(path.join(root, 'params.json'), 'utf8'));
const S = PR.v4.anthropometry.stature_mm.female / PR.v4.anthropometry.stature_mm.male;
const A = G.readGlb(path.join(root, 'input/model.glb')); const W = G.worldMatrices(A.json);
const SOFT = new Set(['Muscles.001', 'Tendon.001', 'Ligament.002', 'Articular_capsule.002', 'Fat.001', 'Fat.002', 'None']);
// upper-limb meshes are excluded by the position of the mesh centroid in the ORIGINAL model (|x| > 0.165 and y > 0.5): the arms hang beside the trunk and would otherwise define the trunk breadth
const ARM = new Set();
{ const o = X.collect(A.json, A.bin, W, () => true); const c = new Map(); for (let i = 0; i < o.n; i++) { const e = c.get(o.ids[i]) || c.set(o.ids[i], [0, 0, 0, 0]).get(o.ids[i]); e[0] += Math.abs(o.P3[i * 3]); e[1] += o.P3[i * 3 + 1]; e[3]++; } for (const [id, e] of c) if (e[0] / e[3] > 0.165 && e[1] / e[3] > 0.5) ARM.add(id); }
const collectSoft = (R) => X.collect(R.json, R.bin, W, (ni, nm, mat) => SOFT.has(mat) && !ARM.has(ni));
// 2D convex hull perimeter (monotone chain) of points [x,z]
function hullPerimeter(pts) {
  if (pts.length < 3) return 0;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1)); let per = 0;
  for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; per += Math.hypot(a[0] - b[0], a[1] - b[1]); }
  return per;
}
// region: {xMin, xMax} in the model's own frame (original-frame metres, scaled by s for the female models by the caller), slab half height
function section(Sset, y, xMin, xMax, half) {
  const pts = []; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < Sset.n; i++) {
    const yy = Sset.P3[i * 3 + 1]; if (Math.abs(yy - y) > half) continue;
    const x = Sset.P3[i * 3], z = Sset.P3[i * 3 + 2]; if (x < xMin || x > xMax) continue;
    pts.push([x, z]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return { n: pts.length, breadth: x1 - x0, depth: z1 - z0, perimeter: hullPerimeter(pts), x0, x1, z0, z1 };
}
const LEVELS = PR.v5 ? PR.v5.measurementLevels_m : null; // original-frame heights, defined in params.json v5
module.exports = { S, collectSoft, section, hullPerimeter };
if (require.main === module) {
  const args = process.argv.slice(2); const profile = args[0] === '--profile'; const files = profile ? args.slice(1) : args;
  const male = collectSoft(A);
  const isMale = (f) => path.basename(f) === 'model.glb';
  if (profile) {
    for (const f of files) {
      const R = isMale(f) ? A : G.readGlb(path.resolve(f)), s = isMale(f) ? 1 : S, Sset = isMale(f) ? male : collectSoft(R);
      console.log(`\n${path.basename(f)} trunk profile (|x| <= 0.2 m, slab +-6 mm), heights in the ORIGINAL frame (female cut at s x height)`);
      console.log('y_orig   breadth mm   depth mm   hull perimeter mm   points');
      for (let y = 0.70; y <= 1.60 + 1e-9; y += 0.02) { const r = section(Sset, y * s, -0.2 * s, 0.2 * s, 0.006); console.log(y.toFixed(2).padEnd(9) + (r.breadth * 1000 / s).toFixed(0).padStart(8) + (r.depth * 1000 / s).toFixed(0).padStart(11) + (r.perimeter * 1000 / s).toFixed(0).padStart(14) + String(r.n).padStart(16)); }
    }
  } else {
    if (!LEVELS) { console.log('params.json has no v5.measurementLevels_m yet'); process.exit(1); }
    const sets = files.map(f => ({ f, s: isMale(f) ? 1 : S, Sset: isMale(f) ? male : collectSoft(G.readGlb(path.resolve(f))) }));
    const maleRow = {};
    const out = [];
    const measure = (name, lv, side) => { // side: 'trunk' | 'leftthigh' | 'neck'
      const row = sets.map(({ s, Sset }) => { const xr = side === 'trunk' ? [-0.2 * s, 0.2 * s] : side === 'leftthigh' ? [0.01 * s, 0.2 * s] : [-0.07 * s, 0.07 * s]; return section(Sset, lv * s, xr[0], xr[1], 0.006); });
      return row;
    };
    for (const [name, def] of Object.entries(LEVELS).filter(([k]) => !k.startsWith('_'))) {
      const rows = measure(name, def.y, def.region);
      out.push([name, def, rows]);
    }
    console.log('level'.padEnd(34) + files.map(f => path.basename(f).slice(0, 16).padStart(34)).join(''));
    for (const [name, def, rows] of out) {
      console.log(`${name.padEnd(34)}` + rows.map((r, i) => `${(r.breadth * 1000 / sets[i].s).toFixed(0)}/${(r.depth * 1000 / sets[i].s).toFixed(0)}/${(r.perimeter * 1000 / sets[i].s).toFixed(0)} (B/D/P mm/s)`.padStart(34)).join('') + '   y=' + def.y);
    }
  }
}
