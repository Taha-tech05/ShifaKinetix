// Geometry metrics for a candidate GLB vs input/model.glb, measured on the WRITTEN files (not in-memory values).
// Usage: node scripts/metrics.cjs output/model-female-v2.glb     (run from female-model-test/)
const fs = require('fs');
const path = require('path');
const G = require('./glb.cjs');
const X = require('./geom.cjs');
const { BONE_MATS } = X;
const root = path.join(__dirname, '..');
const candPath = path.resolve(process.argv[2]);
const tag = path.basename(candPath, '.glb').replace('model-', '');
const OUTD = process.env.METRICS_DIR ? path.resolve(process.env.METRICS_DIR) : path.join(root, 'output'); // trial builds: METRICS_DIR=scratch
const PRM = JSON.parse(fs.readFileSync(path.join(root, 'params.json'), 'utf8'));
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };

const A = G.readGlb(path.join(root, 'input', 'model.glb')), B = G.readGlb(candPath);
const W = G.worldMatrices(A.json);
const nameOf = (ni) => A.json.meshes[A.json.nodes[ni].mesh].name;
const short = (n) => n.replace(/_Generated.*|_grp.*|_Cube.*|_Plane.*|_Cone.*|_Bezier.*/, '');
log(`== METRICS: input/model.glb (before) vs ${path.relative(root, candPath)} (after) ==`);

// ---------------- gather world-space vertex sets ----------------
const allPred = () => true;
const allA = X.collect(A.json, A.bin, W, allPred), allB = X.collect(B.json, B.bin, W, allPred);
const bonePred = (ni, nm, mat) => BONE_MATS.has(mat);
const boneA = X.collect(A.json, A.bin, W, bonePred), boneB = X.collect(B.json, B.bin, W, bonePred);
const musPred = (ni, nm, mat) => mat === 'Muscles.001' || mat === 'Tendon.001';
const musA = X.collect(A.json, A.bin, W, musPred), musB = X.collect(B.json, B.bin, W, musPred);

// ---------------- per-node stats ----------------
const nNodes = A.json.nodes.length;
function nodeStats(S) {
  const bb = Array.from({ length: nNodes }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]), c = Array.from({ length: nNodes }, () => [0, 0, 0]), n = new Int32Array(nNodes);
  for (let i = 0; i < S.n; i++) {
    const id = S.ids[i], b = bb[id]; n[id]++;
    for (let k = 0; k < 3; k++) { const v = S.P3[i * 3 + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; c[id][k] += v; }
  }
  for (let i = 0; i < nNodes; i++) if (n[i]) for (let k = 0; k < 3; k++) c[i][k] /= n[i];
  return { bb, c, n };
}
const stA = nodeStats(allA), stB = nodeStats(allB);

// ---------------- 1. achieved breadths vs ANSUR targets ----------------
function extent(S, idPred, axis, yLo, yHi, xAbsMax = 9) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < S.n; i++) {
    if (!idPred(S.ids[i])) continue;
    const y = S.P3[i * 3 + 1]; if (y < yLo || y > yHi || Math.abs(S.P3[i * 3]) > xAbsMax) continue;
    const v = S.P3[i * 3 + axis]; if (v < mn) mn = v; if (v > mx) mx = v;
  }
  return { mn, mx, w: mx - mn };
}
const nodesMatching = (re) => { const s = new Set(); A.json.nodes.forEach((n, i) => { if (n.mesh != null && re.test(nameOf(i))) s.add(i); }); return (id) => s.has(id); };
const V2 = PRM.v2.anthropometry, Sref = V2.stature_mm.female / V2.stature_mm.male;
const tgt = (k) => V2[k].female / V2[k].male;
log('\n== ACHIEVED vs ANSUR II TARGET (female/male ratio of the whole body; target = mean ratio from the real CSVs) ==');
const rowsT = [];
{
  const hA = Math.max(...stA.bb.map(b => b[4])), hB = Math.max(...stB.bb.map(b => b[4]));
  rowsT.push(['stature (top of head)', hB / hA, tgt('stature_mm')]);
  const sc = nodesMatching(/^Scapula\./), a = extent(allA, sc, 0, 1.30, 1.6), b = extent(allB, sc, 0, 1.30 * Sref, 1.6);
  rowsT.push(['biacromial (scapula lateral extent, both sides)', b.w / a.w, tgt('biacromial_breadth_mm')]);
  const dl = nodesMatching(/deltoid_u?scle\.|^Acromial_part_of_deltoid|^Clavicular_part_of_deltoid/), da = extent(allA, dl, 0, 1.2, 1.6), db = extent(allB, dl, 0, 1.2 * Sref, 1.6);
  rowsT.push(['bideltoid (deltoid muscle lateral extent)', db.w / da.w, tgt('bideltoid_breadth_mm')]);
  const hp = nodesMatching(/^Hip_bone\./), ha = extent(allA, hp, 0, 0.98, 1.05), hb = extent(allB, hp, 0, 0.98 * Sref, 1.05);
  rowsT.push(['bicristal (hip bone extent at iliac-crest height)', hb.w / ha.w, tgt('bicristal_breadth_mm')]);
  const hs = nodesMatching(/^(Fascia_lata|Gluteus_(maximus|medius)|Tensor_fasciae_latae|Vastus_lateralis|Rectus_femoris)/), sa = extent(allA, hs, 0, 0.80, 0.95), sb = extent(allB, hs, 0, 0.80 * Sref, 0.95 * Sref);
  rowsT.push(['hip breadth, soft tissue (fascia lata/gluteals/vastus lat. at 0.80-0.95 m)', sb.w / sa.w, tgt('hip_breadth_mm')]);
}
log('measure'.padEnd(78) + 'achieved'.padStart(9) + 'target'.padStart(9) + 'diff'.padStart(9));
for (const [n, a, t] of rowsT) log(n.padEnd(78) + a.toFixed(4).padStart(9) + t.toFixed(4).padStart(9) + ((a - t) * 100).toFixed(2).padStart(8) + '%');

// ---------------- 2. muscle sample sets ----------------
const musNodes = []; // [start,end) ranges per node in mus*
for (let i = 0; i < musA.n;) { let j = i; while (j < musA.n && musA.ids[j] === musA.ids[i]) j++; musNodes.push([musA.ids[i], i, j]); i = j; }
const muscles = [];
const take = (arr, m) => { const st = Math.max(1, Math.floor(arr.length / m)); const r = []; for (let i = 0; i < arr.length; i += st) r.push(arr[i]); return r; };
for (const [ni, s, e] of musNodes) {
  const bellyIdx = []; for (let i = s; i < e; i++) if (musA.isBelly[i]) bellyIdx.push(i);
  if (bellyIdx.length < 10) continue;
  const stride = Math.max(1, Math.floor(bellyIdx.length / 40000)), pts = [];
  for (let k = 0; k < bellyIdx.length; k += stride) { const i = bellyIdx[k]; pts.push(musA.P3[i * 3], musA.P3[i * 3 + 1], musA.P3[i * 3 + 2]); }
  const { axis, mean } = X.principalAxis(pts, pts.length / 3);
  const t = new Float64Array(e - s); let tlo = Infinity, thi = -Infinity;
  for (let i = s; i < e; i++) { const v = (musA.P3[i * 3] - mean[0]) * axis[0] + (musA.P3[i * 3 + 1] - mean[1]) * axis[1] + (musA.P3[i * 3 + 2] - mean[2]) * axis[2]; t[i - s] = v; if (v < tlo) tlo = v; if (v > thi) thi = v; }
  const span = thi - tlo, eA = [], eB = [];
  for (let i = s; i < e; i++) { const v = t[i - s]; if (v <= tlo + 0.08 * span) eA.push(i); else if (v >= thi - 0.08 * span) eB.push(i); }
  muscles.push({ ni, name: nameOf(ni), endA: take(eA, 200), endB: take(eB, 200), belly: take(bellyIdx, 300) });
}
log(`\n${muscles.length} muscles sampled (≤200 vertices per end, ≤300 belly vertices)`);

const PEN = 0.0005;
function boneMeasure(S, M) { // S: bone vertex set (state), M: muscle vertex set (same state)
  const g = X.makeGrid(S.P3, S.n, S.ids), out = [];
  for (const m of muscles) {
    const gap = (idx) => { let mn = Infinity; for (const i of idx) { const r = X.nearest(g, M.P3[i * 3], M.P3[i * 3 + 1], M.P3[i * 3 + 2], 16); if (r.d < mn) mn = r.d; } return mn; };
    let pen = 0, near = 0, dsum = 0, dmax = 0;
    for (const i of m.belly) {
      const x = M.P3[i * 3], y = M.P3[i * 3 + 1], z = M.P3[i * 3 + 2], r = X.nearest(g, x, y, z, 4); if (r.i < 0 || r.d > 0.015) continue; near++; // only samples with a bone vertex within 15 mm: farther away the nearest-vertex normal says nothing about being inside
      const d = (x - S.P3[r.i * 3]) * S.N3[r.i * 3] + (y - S.P3[r.i * 3 + 1]) * S.N3[r.i * 3 + 1] + (z - S.P3[r.i * 3 + 2]) * S.N3[r.i * 3 + 2];
      if (d < -PEN) { pen++; dsum += -d; if (-d > dmax) dmax = -d; }
    }
    out.push({ gA: gap(m.endA), gB: gap(m.endB), pen, near, dmean: pen ? dsum / pen : 0, dmax });
  }
  return out;
}
log('\n(measuring muscle-to-bone ...)');
const mb = boneMeasure(boneA, musA), ma = boneMeasure(boneB, musB);
const rows = muscles.map((m, i) => ({ name: m.name, gA0: mb[i].gA * 1000, gA1: ma[i].gA * 1000, gB0: mb[i].gB * 1000, gB1: ma[i].gB * 1000, pf0: mb[i].near ? mb[i].pen / mb[i].near : 0, pf1: ma[i].near ? ma[i].pen / ma[i].near : 0, dm0: mb[i].dmean * 1000, dm1: ma[i].dmean * 1000, dx0: mb[i].dmax * 1000, dx1: ma[i].dmax * 1000 }));
fs.writeFileSync(path.join(OUTD, `muscle-bone-metrics-${tag}.csv`), ['muscle,gapA_before_mm,gapA_after_mm,deltaA,gapB_before_mm,gapB_after_mm,deltaB,pen_frac_before,pen_frac_after,pen_mean_before_mm,pen_mean_after_mm,pen_max_before_mm,pen_max_after_mm'].concat(rows.map(r => [r.name, r.gA0.toFixed(2), r.gA1.toFixed(2), (r.gA1 - r.gA0).toFixed(2), r.gB0.toFixed(2), r.gB1.toFixed(2), (r.gB1 - r.gB0).toFixed(2), r.pf0.toFixed(4), r.pf1.toFixed(4), r.dm0.toFixed(2), r.dm1.toFixed(2), r.dx0.toFixed(2), r.dx1.toFixed(2)].join(','))).join('\n') + '\n');
const ends = rows.flatMap(r => [{ n: r.name, e: 'A', b: r.gA0, a: r.gA1 }, { n: r.name, e: 'B', b: r.gB0, a: r.gB1 }]).filter(d => Number.isFinite(d.b) && Number.isFinite(d.a) && d.b < 60 && d.a < 60);
const dl = ends.map(d => d.a - d.b).sort((x, y) => x - y), qf = (p) => dl[Math.min(dl.length - 1, Math.floor(p * dl.length))];
const med = (v) => v.slice().sort((x, y) => x - y)[Math.floor(v.length / 2)];
log(`\n== MUSCLE-TO-BONE ATTACHMENT GAP (min distance of a muscle's end 8% of vertices to the nearest bone vertex) ==`);
log(`ends with a bone within 60 mm both before and after: ${ends.length} of ${muscles.length * 2}`);
log(`median gap: before ${med(ends.map(d => d.b)).toFixed(2)} mm, after ${med(ends.map(d => d.a)).toFixed(2)} mm`);
log(`change (after - before) mm: min ${dl[0].toFixed(2)}  p10 ${qf(0.1).toFixed(2)}  median ${qf(0.5).toFixed(2)}  p90 ${qf(0.9).toFixed(2)}  p99 ${qf(0.99).toFixed(2)}  max ${dl[dl.length - 1].toFixed(2)}  mean ${(dl.reduce((x, y) => x + y, 0) / dl.length).toFixed(3)}`);
log(`ends whose gap grew by > 1 mm: ${dl.filter(v => v > 1).length}; > 2 mm: ${dl.filter(v => v > 2).length}; > 5 mm: ${dl.filter(v => v > 5).length}`);
log('20 largest increases:');
ends.sort((x, y) => (y.a - y.b) - (x.a - x.b)).slice(0, 20).forEach(d => log(`  ${short(d.n).padEnd(46)} end ${d.e}  ${d.b.toFixed(2)} -> ${d.a.toFixed(2)}  (${(d.a - d.b >= 0 ? '+' : '') + (d.a - d.b).toFixed(2)})`));
log('shoulder muscles (per muscle, both ends, mm):');
for (const r of rows.filter(r => /^(Acromial_part|Clavicular_part_of_deltoid|Scapular_part_of_deltoid|Supraspinatus|Infraspinatus|Subscapular|Teres_(minor|major))/.test(r.name))) log(`  ${short(r.name).padEnd(44)} endA ${r.gA0.toFixed(2)} -> ${r.gA1.toFixed(2)}   endB ${r.gB0.toFixed(2)} -> ${r.gB1.toFixed(2)}`);
const sum = (arr, f) => arr.reduce((x, y) => x + f(y), 0);
const pB = sum(mb, v => v.pen), pA = sum(ma, v => v.pen), nB = sum(mb, v => v.near), nA = sum(ma, v => v.near);
log('\n== MUSCLE-IN-BONE (belly samples with a bone vertex within 15 mm that lie more than 0.5 mm behind that vertex tangent plane) ==');
log(`fraction inside: before ${(pB / nB * 100).toFixed(2)} % (${pB}/${nB}), after ${(pA / nA * 100).toFixed(2)} % (${pA}/${nA})`);
log(`mean depth of inside samples: before ${(sum(mb, v => v.dmean * v.pen) / Math.max(1, pB) * 1000).toFixed(2)} mm, after ${(sum(ma, v => v.dmean * v.pen) / Math.max(1, pA) * 1000).toFixed(2)} mm; max depth before ${(Math.max(...mb.map(v => v.dmax)) * 1000).toFixed(1)} mm, after ${(Math.max(...ma.map(v => v.dmax)) * 1000).toFixed(1)} mm`);
log('muscles whose max depth grew by more than 5 mm:');
rows.filter(r => r.dx1 - r.dx0 > 5).sort((a, b) => (b.dx1 - b.dx0) - (a.dx1 - a.dx0)).slice(0, 12).forEach(r => log(`  ${short(r.name).padEnd(46)} max depth ${r.dx0.toFixed(1)} -> ${r.dx1.toFixed(1)} mm  (inside fraction ${(r.pf0 * 100).toFixed(1)} % -> ${(r.pf1 * 100).toFixed(1)} %)`));
log('10 largest rises in inside fraction:');
rows.slice().sort((a, b) => (b.pf1 - b.pf0) - (a.pf1 - a.pf0)).slice(0, 10).forEach(r => log(`  ${short(r.name).padEnd(46)} ${(r.pf0 * 100).toFixed(1)} % -> ${(r.pf1 * 100).toFixed(1)} %`));

// ---------------- 3. muscle-to-muscle overlap ----------------
const bellyOnly = (M) => { const idx = []; for (let i = 0; i < M.n; i++) if (M.isBelly[i]) idx.push(i); const P3 = new Float32Array(idx.length * 3), N3 = new Float32Array(idx.length * 3), ids = new Int32Array(idx.length); idx.forEach((i, k) => { for (let c = 0; c < 3; c++) { P3[k * 3 + c] = M.P3[i * 3 + c]; N3[k * 3 + c] = M.N3[i * 3 + c]; } ids[k] = M.ids[i]; }); return { P3, N3, ids, n: idx.length }; };
function mmMeasure(M) {
  const Bm = bellyOnly(M), g = X.makeGrid(Bm.P3, Bm.n, Bm.ids), per = new Map(), pair = new Map();
  let tot = 0, ins = 0, dsum = 0;
  for (const m of muscles) {
    let c = 0, n = 0;
    for (const i of m.belly) {
      const x = M.P3[i * 3], y = M.P3[i * 3 + 1], z = M.P3[i * 3 + 2], r = X.nearest(g, x, y, z, 3, m.ni); if (r.i < 0) continue; n++;
      const d = (x - Bm.P3[r.i * 3]) * Bm.N3[r.i * 3] + (y - Bm.P3[r.i * 3 + 1]) * Bm.N3[r.i * 3 + 1] + (z - Bm.P3[r.i * 3 + 2]) * Bm.N3[r.i * 3 + 2];
      if (d < -PEN) { c++; dsum += -d; const k = m.ni + '>' + Bm.ids[r.i]; pair.set(k, (pair.get(k) || 0) + 1); }
    }
    tot += n; ins += c; per.set(m.ni, { n, c });
  }
  return { tot, ins, dmean: ins ? dsum / ins : 0, per, pair };
}
log('\n(measuring muscle-to-muscle ...)');
const ob = mmMeasure(musA), oa = mmMeasure(musB);
log('\n== MUSCLE-TO-MUSCLE OVERLAP (belly sample inside another muscle: more than 0.5 mm behind the nearest other-muscle vertex tangent plane, search radius 15 mm) ==');
log(`samples with another muscle within 15 mm: before ${ob.tot}, after ${oa.tot}`);
log(`fraction inside another muscle: before ${(ob.ins / ob.tot * 100).toFixed(2)} % (${ob.ins}), after ${(oa.ins / oa.tot * 100).toFixed(2)} % (${oa.ins}); mean depth before ${(ob.dmean * 1000).toFixed(2)} mm, after ${(oa.dmean * 1000).toFixed(2)} mm`);
const dpm = muscles.map(m => ({ n: m.name, b: ob.per.get(m.ni).c / Math.max(1, ob.per.get(m.ni).n), a: oa.per.get(m.ni).c / Math.max(1, oa.per.get(m.ni).n) })).sort((x, y) => (y.a - y.b) - (x.a - x.b));
log('10 muscles whose overlap fraction rose most:'); dpm.slice(0, 10).forEach(d => log(`  ${short(d.n).padEnd(46)} ${(d.b * 100).toFixed(1)} % -> ${(d.a * 100).toFixed(1)} %`));
log('10 muscle pairs with the most overlapping samples after (before in brackets):');
[...oa.pair].sort((x, y) => y[1] - x[1]).slice(0, 10).forEach(([k, v]) => { const [p, q] = k.split('>').map(Number); log(`  ${short(nameOf(p)).padEnd(34)} in ${short(nameOf(q)).padEnd(34)} ${v} (${ob.pair.get(k) || 0})`); });

// ---------------- 4. bone-to-bone joint gaps ----------------
log('\n== BONE-TO-BONE JOINT GAPS (min vertex distance between the two bones; same sample before/after) ==');
const jointPairs = [['^Femur\\.l', '^Hip_bone\\.l', 'hip L'], ['^Femur\\.r', '^Hip_bone\\.r', 'hip R'], ['^Humerus\\.l', '^Scapula\\.l', 'glenohumeral L'], ['^Humerus\\.r', '^Scapula\\.r', 'glenohumeral R'],
  ['^Clavicle\\.l', '^Scapula\\.l', 'acromioclavicular L'], ['^Clavicle\\.r', '^Scapula\\.r', 'acromioclavicular R'], ['^Clavicle\\.l', '^Manubrium', 'sternoclavicular L'], ['^Clavicle\\.r', '^Manubrium', 'sternoclavicular R'],
  ['^Sacrum', '^Hip_bone\\.l', 'sacroiliac L'], ['^Sacrum', '^Hip_bone\\.r', 'sacroiliac R'], ['^Hip_bone\\.l', '^Hip_bone\\.r', 'pubic symphysis'], ['^Humerus\\.l', '^Radius\\.l', 'elbow L'], ['^Femur\\.l', '^Tibia\\.l', 'knee L'], ['^Femur\\.l', '^Patella\\.l', 'patellofemoral L']];
function jointGap(reA, reB) {
  const ida = nodesMatching(new RegExp(reA)), idb = nodesMatching(new RegExp(reB));
  const pick = (S, f) => { const r = []; for (let i = 0; i < S.n; i++) if (f(S.ids[i])) r.push(i); return r; };
  const ia = pick(boneA, ida), ib = pick(boneA, idb); if (!ia.length || !ib.length) return null;
  const st = Math.max(1, Math.floor(ia.length / 20000)), sa = ia.filter((_, k) => k % st === 0);
  const run = (S) => { const P = new Float32Array(ib.length * 3); ib.forEach((i, k) => { for (let c = 0; c < 3; c++) P[k * 3 + c] = S.P3[i * 3 + c]; }); const g = X.makeGrid(P, ib.length, new Int32Array(ib.length)); let mn = Infinity; for (const i of sa) { const r = X.nearest(g, S.P3[i * 3], S.P3[i * 3 + 1], S.P3[i * 3 + 2], 20); if (r.d < mn) mn = r.d; } return mn * 1000; };
  return [run(boneA), run(boneB)];
}
for (const [a, b, label] of jointPairs) { const r = jointGap(a, b); if (r) log(`${label.padEnd(22)} ${r[0].toFixed(2).padStart(7)} -> ${r[1].toFixed(2).padStart(7)} mm   (${(r[1] - r[0] >= 0 ? '+' : '') + (r[1] - r[0]).toFixed(2)})`); }

// ---------------- 5. symmetry and most-changed meshes ----------------
const sideKey = (n) => n.replace(/\.[lr](\.\d+)?_.*$/, (m) => m.replace(/^\.[lr]/, '.#'));
const byKey = new Map();
for (let ni = 0; ni < nNodes; ni++) { if (A.json.nodes[ni].mesh == null) continue; const nm = nameOf(ni), m = nm.match(/\.([lr])(\.\d+)?_/); if (!m) continue; const k = sideKey(nm); (byKey.get(k) || byKey.set(k, {}).get(k))[m[1]] = ni; }
const mir = (bb) => [-bb[3], bb[1], bb[2], -bb[0], bb[4], bb[5]];
let pairs = 0, wB = 0, wA = 0, wI = 0, wIn = '', cB = 0, cA = 0;
for (const pr of byKey.values()) {
  if (pr.l == null || pr.r == null) continue; pairs++;
  const d = (st) => Math.max(...st.bb[pr.l].map((v, i) => Math.abs(v - mir(st.bb[pr.r])[i]))) * 1000;
  const cc = (st) => Math.hypot(st.c[pr.l][0] + st.c[pr.r][0], st.c[pr.l][1] - st.c[pr.r][1], st.c[pr.l][2] - st.c[pr.r][2]) * 1000;
  const dB = d(stA), dA = d(stB); wB = Math.max(wB, dB); wA = Math.max(wA, dA); if (dA - dB > wI) { wI = dA - dB; wIn = nameOf(pr.l); }
  cB = Math.max(cB, cc(stA)); cA = Math.max(cA, cc(stB));
}
log('\n== LEFT/RIGHT SYMMETRY ==');
log(`${pairs} mesh pairs: worst bbox asymmetry before ${wB.toFixed(3)} mm, after ${wA.toFixed(3)} mm; largest introduced ${wI.toFixed(3)} mm (${short(wIn)}); worst centroid asymmetry before ${cB.toFixed(3)} mm, after ${cA.toFixed(3)} mm`);
const recs = [];
for (let ni = 0; ni < nNodes; ni++) {
  if (A.json.nodes[ni].mesh == null) continue; const bb = stA.bb[ni], ba = stB.bb[ni]; let sz = 0;
  for (let k = 0; k < 3; k++) { const sb = bb[k + 3] - bb[k]; if (sb > 1e-4) sz = Math.max(sz, Math.abs((ba[k + 3] - ba[k]) / (Sref * sb) - 1) * 100); }
  const maxSize = Math.max(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2], 1e-6);
  const shift = Math.hypot(...[0, 1, 2].map(k => stB.c[ni][k] - Sref * stA.c[ni][k]));
  recs.push({ name: nameOf(ni), sz, shiftMm: shift * 1000, score: Math.max(sz, shift / maxSize * 100) });
}
const sc = recs.map(r => r.score);
const sz = recs.map(r => r.sz), szMean = sz.reduce((x, y) => x + y, 0) / sz.length, szSd = Math.sqrt(sz.reduce((x, y) => x + (y - szMean) ** 2, 0) / sz.length);
log('\n== MESHES CHANGED MOST beyond the uniform stature scale ==');
log(`all ${recs.length} meshes: shape change (bbox size vs uniform-scaled original) mean ${szMean.toFixed(2)} %, median ${med(sz).toFixed(2)} %; centroid shift beyond s*p: median ${med(recs.map(r => r.shiftMm)).toFixed(2)} mm`);
log('top 20 by SHAPE change (size %, scale-invariant):');
recs.slice().sort((x, y) => y.sz - x.sz).slice(0, 20).forEach((r, i) => log(String(i + 1).padEnd(4) + short(r.name).padEnd(50) + r.sz.toFixed(2).padStart(8) + ' %   shift ' + r.shiftMm.toFixed(2) + ' mm'));
log('top 20 by SHIFT of the centroid beyond the uniform scale (mm):');
recs.slice().sort((x, y) => y.shiftMm - x.shiftMm).slice(0, 20).forEach((r, i) => log(String(i + 1).padEnd(4) + short(r.name).padEnd(50) + r.shiftMm.toFixed(2).padStart(8) + ' mm   shape ' + r.sz.toFixed(2) + ' %'));
log(`shape-change outliers (> mean + 3 sd = ${(szMean + 3 * szSd).toFixed(2)} %): ${recs.filter(r => r.sz > szMean + 3 * szSd).length}`);
fs.writeFileSync(path.join(OUTD, `metrics-${tag}.txt`), lines.join('\n') + '\n');
