// Phase 7 metric: gap between Fascia_lata and the muscle surface under it, measured on the written file.
// usage: node scripts/fascia-gap.cjs output/model-female-v3.glb   -> prints distribution by height band (before vs after, mm)
const path = require('path'); const G = require('./glb.cjs'); const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const A = G.readGlb(path.join(root, 'input/model.glb')), B = G.readGlb(path.resolve(process.argv[2]));
const W = G.worldMatrices(A.json);
const sets = (R) => {
  const f = X.collect(R.json, R.bin, W, (ni, nm) => /^Fascia_lata\./.test(nm));
  const m = X.collect(R.json, R.bin, W, (ni, nm, mat) => mat === 'Muscles.001' && /^(Gluteus|Vastus|Rectus_femoris|Tensor_fasciae|Biceps_femoris|Semi|Sartorius|Adductor_(longus|brevis|magnus)|Gracilis|Pectineus|Piriformis|Gemell|Obturator|Quadratus_femoris)/.test(nm)); // thigh and hip muscles only (the arms hang next to the hips)
  return { f, m, g: X.makeGrid(m.P3, m.n, m.ids) };
};
const sa = sets(A), sb = sets(B);
const Sref = 1628.5 / 1756.2;
const bands = [[0.40, 0.55], [0.55, 0.70], [0.70, 0.85], [0.85, 1.00]];
const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
const out = [];
const log = (s) => { console.log(s); out.push(s); };
log(`== FASCIA LATA to nearest muscle-belly vertex (mm), vertices sampled every 5th; ${path.basename(process.argv[2])} ==`);
let allB = [], allA = [];
for (const [lo, hi] of bands) {
  const db = [], da = [];
  for (let i = 0; i < sa.f.n; i += 5) {
    const y0 = sa.f.P3[i * 3 + 1]; if (y0 < lo || y0 >= hi) continue;
    const r0 = X.nearest(sa.g, sa.f.P3[i * 3], y0, sa.f.P3[i * 3 + 2], 14), r1 = X.nearest(sb.g, sb.f.P3[i * 3], sb.f.P3[i * 3 + 1], sb.f.P3[i * 3 + 2], 14);
    if (r0.i < 0 || r1.i < 0) continue; db.push(r0.d * 1000); da.push(r1.d * 1000);
  }
  allB = allB.concat(db); allA = allA.concat(da);
  log(`orig y ${lo.toFixed(2)}-${hi.toFixed(2)} (n=${db.length}): median ${q(db, .5).toFixed(2)} -> ${q(da, .5).toFixed(2)}   p90 ${q(db, .9).toFixed(2)} -> ${q(da, .9).toFixed(2)}   p99 ${q(db, .99).toFixed(2)} -> ${q(da, .99).toFixed(2)}   (growth of the median gap beyond the uniform scale: ${(q(da, .5) - Sref * q(db, .5)).toFixed(2)} mm)`);
}
log(`all bands (n=${allB.length}): median ${q(allB, .5).toFixed(2)} -> ${q(allA, .5).toFixed(2)}, p90 ${q(allB, .9).toFixed(2)} -> ${q(allA, .9).toFixed(2)}, p99 ${q(allB, .99).toFixed(2)} -> ${q(allA, .99).toFixed(2)}`);
// fascia sinking into muscle: fraction of fascia vertices lying behind the nearest muscle vertex tangent plane by > 0.5 mm
const behind = (S) => { let n = 0, c = 0; for (let i = 0; i < S.f.n; i += 5) { const x = S.f.P3[i * 3], y = S.f.P3[i * 3 + 1], z = S.f.P3[i * 3 + 2], r = X.nearest(S.g, x, y, z, 6); if (r.i < 0 || r.d > 0.02) continue; n++; const d = (x - S.m.P3[r.i * 3]) * S.m.N3[r.i * 3] + (y - S.m.P3[r.i * 3 + 1]) * S.m.N3[r.i * 3 + 1] + (z - S.m.P3[r.i * 3 + 2]) * S.m.N3[r.i * 3 + 2]; if (d < -0.0005) c++; } return [c, n]; };
const [cb, nb] = behind(sa), [ca, na] = behind(sb);
log(`fascia vertices BEHIND the nearest muscle tangent plane (> 0.5 mm, muscle within 20 mm): before ${(100 * cb / nb).toFixed(2)} % (${cb}/${nb}), after ${(100 * ca / na).toFixed(2)} % (${ca}/${na})`);
// lateral overhang: outermost fascia (98th percentile of |x|) minus outermost muscle belly (98th percentile of |x|), per height band, left thigh side only (x > 0)
const lat = (S, lo, hi, which) => { const v = []; const T = which === 'f' ? S.f : S.m; for (let i = 0; i < T.n; i++) { const x = T.P3[i * 3], y = T.P3[i * 3 + 1]; if (x > 0.03 && y >= lo && y < hi && (which === 'f' || T.isBelly[i])) v.push(x); } return q(v, 0.98); };
log('lateral overhang of the fascia beyond the outermost muscle belly (left side, 98th percentile of x, mm):');
for (const [lo, hi] of bands) {
  const ob = (lat(sa, lo, hi, 'f') - lat(sa, lo, hi, 'm')) * 1000, oa = (lat(sb, lo * Sref, hi * Sref, 'f') - lat(sb, lo * Sref, hi * Sref, 'm')) * 1000;
  log(`  orig y ${lo.toFixed(2)}-${hi.toFixed(2)}: before ${ob.toFixed(1)} mm   after ${oa.toFixed(1)} mm   (uniform scale alone would give ${(ob * Sref).toFixed(1)})`);
}
if (process.argv[3]) require('fs').writeFileSync(path.resolve(process.argv[3]), out.join('\n') + '\n');
