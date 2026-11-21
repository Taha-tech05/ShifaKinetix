// Phase 7 geometry report on WRITTEN files: ribcage width by level, sternum length, bitrochanteric breadth, femoral axis tilt, knee centre, pelvis.
// usage: node scripts/v4-geometry.cjs a.glb [b.glb ...] > text   (run from female-model-test/); every ratio is divided by the stature scale s so 1.000 = uniform scale only
const path = require('path'); const G = require('./glb.cjs'); const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const S = 1628.5 / 1756.2;
const A = G.readGlb(path.join(root, 'input/model.glb')); const W = G.worldMatrices(A.json);
const nameOf = (ni) => A.json.meshes[A.json.nodes[ni].mesh].name;
const pick = (R, re) => X.collect(R.json, R.bin, W, (ni, nm) => re.test(nm));
const files = process.argv.slice(2).map(f => ({ f, R: G.readGlb(path.resolve(f)) }));
const ext = (S_, k, f) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < S_.n; i++) { if (f && !f(i)) continue; const v = S_.P3[i * 3 + k]; if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
const out = [], log = (s = '') => { console.log(s); out.push(s); };
const cand = files.map(({ f, R }) => ({ name: path.basename(f), R }));
const hdr = (t) => log('\n' + t + '\n' + ''.padEnd(70) + cand.map(c => c.name.slice(0, 18).padStart(19)).join(''));
const row = (label, fn) => log(label.padEnd(70) + cand.map(c => String(fn(c.R)).padStart(19)).join(''));
const O = A; // original
// ---- ribcage width (max |x| of ribs + costal cartilages) per rib level, ratio candidate / (s * original)
hdr('RIBCAGE lateral half-width = max |x| of the rib, ratio to (s x original); 1.000 = uniform scale only');
for (const [lab, re] of [['1st rib', /^1st_rib/], ['2nd rib', /^2d_rib/], ['3rd rib', /^3rd_rib/], ['4th rib', /^4th_rib/], ['5th rib', /^5th_rib/], ['7th rib', /^7th_rib/], ['9th rib', /^9th_rib/], ['12th rib', /^12th_rib/]]) {
  const o = pick(O, re), [, oh] = ext(o, 0, (i) => o.P3[i * 3] > 0);
  row(lab + ` (original max x ${(oh * 1000).toFixed(0)} mm, y ${(ext(o, 1)[0]).toFixed(2)}-${(ext(o, 1)[1]).toFixed(2)})`, (R) => { const c = pick(R, re); return (ext(c, 0, (i) => c.P3[i * 3] > 0)[1] / (S * oh)).toFixed(3); });
}
// ---- sternum length (top of manubrium to bottom of xiphoid), vertical
hdr('STERNUM vertical length (manubrium top to xiphoid bottom), mm and ratio to (s x original)');
{
  const man = pick(O, /^Manubrium/), xip = pick(O, /^Xiphoid/), top0 = ext(man, 1)[1], bot0 = ext(xip, 1)[0], len0 = top0 - bot0;
  row(`original length ${(len0 * 1000).toFixed(1)} mm`, (R) => { const m = pick(R, /^Manubrium/), x = pick(R, /^Xiphoid/); const len = ext(m, 1)[1] - ext(x, 1)[0]; return `${(len * 1000).toFixed(1)} mm (${(len / (S * len0)).toFixed(3)})`; });
  row('xiphoid tip height above the uniform-scaled position (mm)', (R) => { const x = pick(R, /^Xiphoid/); return ((ext(x, 1)[0] - S * bot0) * 1000).toFixed(2); });
  row('manubrium top height vs uniform scale (mm)', (R) => { const m = pick(R, /^Manubrium/); return ((ext(m, 1)[1] - S * top0) * 1000).toFixed(2); });
}
// ---- femur
hdr('FEMUR (left / right averaged where noted)');
{
  const sets = ['l', 'r'].map(sd => { const o = pick(O, new RegExp('^Femur\\.' + sd)); let yMin = Infinity, yMax = -Infinity; for (let i = 0; i < o.n; i++) { const y = o.P3[i * 3 + 1]; if (y < yMin) yMin = y; if (y > yMax) yMax = y; } const sgn = sd === 'l' ? 1 : -1; const kIdx = [], hIdx = []; let med = Infinity; for (let i = 0; i < o.n; i++) { const y = o.P3[i * 3 + 1]; if (y < yMin + 0.035) kIdx.push(i); if (y > yMax - 0.07) med = Math.min(med, sgn * o.P3[i * 3]); } for (let i = 0; i < o.n; i++) if (o.P3[i * 3 + 1] > yMax - 0.07 && sgn * o.P3[i * 3] < med + 0.035) hIdx.push(i); return { sd, sgn, o, kIdx, hIdx }; });
  const cen = (S_, idx) => { const c = [0, 0, 0]; for (const i of idx) for (let k = 0; k < 3; k++) c[k] += S_.P3[i * 3 + k]; return c.map(v => v / idx.length); };
  const tilt = (S_, st) => { const K = cen(S_, st.kIdx), H = cen(S_, st.hIdx); return Math.atan2(st.sgn * (H[0] - K[0]), H[1] - K[1]) * 180 / Math.PI; };
  const t0 = sets.map(st => tilt(st.o, st));
  log(`original head-to-knee line tilt in the coronal plane (+ = head lateral of knee): left ${t0[0].toFixed(2)} deg, right ${t0[1].toFixed(2)} deg`);
  row('head-to-knee line tilt, L / R (deg)', (R) => sets.map(st => tilt(pick(R, new RegExp('^Femur\\.' + st.sd)), st).toFixed(2)).join(' / '));
  row('tilt change vs original, L / R (deg)', (R) => sets.map((st, i) => (tilt(pick(R, new RegExp('^Femur\\.' + st.sd)), st) - t0[i]).toFixed(2)).join(' / '));
  row('knee end centre moved vs uniform scale, L / R (mm)', (R) => sets.map(st => { const c = pick(R, new RegExp('^Femur\\.' + st.sd)); const a = cen(c, st.kIdx), b = cen(st.o, st.kIdx).map(v => v * S); return (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000).toFixed(2); }).join(' / '));
  row('head centre moved vs uniform scale: lateral, L / R (mm)', (R) => sets.map(st => { const c = pick(R, new RegExp('^Femur\\.' + st.sd)); const a = cen(c, st.hIdx), b = cen(st.o, st.hIdx).map(v => v * S); return (st.sgn * (a[0] - b[0]) * 1000).toFixed(2); }).join(' / '));
  row('bitrochanteric breadth (femur max |x| x2), mm', (R) => { const l = pick(R, /^Femur\.l/), r = pick(R, /^Femur\.r/); return ((ext(l, 0)[1] - ext(r, 0)[0]) * 1000).toFixed(1); });
  const lo = pick(O, /^Femur\.l/), ro = pick(O, /^Femur\.r/), b0 = ext(lo, 0)[1] - ext(ro, 0)[0];
  row(`bitrochanteric ratio to (s x original ${(b0 * 1000).toFixed(1)} mm)`, (R) => { const l = pick(R, /^Femur\.l/), r = pick(R, /^Femur\.r/); return ((ext(l, 0)[1] - ext(r, 0)[0]) / (S * b0)).toFixed(4); });
}
// ---- pelvis
hdr('PELVIS (Hip_bone), ratio to (s x original)');
{
  const bw = (R, yLo, yHi) => { const h = pick(R, /^Hip_bone\./); const f = (i) => h.P3[i * 3 + 1] >= yLo && h.P3[i * 3 + 1] < yHi; const [a, b] = ext(h, 0, f); return b - a; };
  const ho = pick(O, /^Hip_bone\./);
  for (const [lab, yLo, yHi] of [['ischium level y 0.78-0.84', 0.78, 0.84], ['acetabulum level y 0.84-0.88', 0.84, 0.88], ['lower iliac y 0.88-0.95', 0.88, 0.95], ['iliac crest y 0.98-1.05', 0.98, 1.05]]) {
    const w0 = bw(O, yLo, yHi);
    row(`${lab} (original width ${(w0 * 1000).toFixed(0)} mm)`, (R) => (bw(R, yLo * S, yHi * S) / (S * w0)).toFixed(3));
  }
}
if (process.env.OUTFILE) require('fs').writeFileSync(path.resolve(process.env.OUTFILE), out.join('\n') + '\n');
