// (a) Are the gluteus maximus/medius "penetrations" real or a measurement artifact?
// For every belly vertex of the chosen muscles: nearest-bone-vertex depth (the method metrics.cjs uses), then, for the worst ones,
// the EXACT signed distance to the nearest bone triangle mesh (closest point on triangle + ray-parity inside test), before and after.
// Usage: node scripts/investigate-gluteal.cjs output/model-female.glb [regex]
const fs = require('fs');
const path = require('path');
const G = require('./glb.cjs');
const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const candPath = path.resolve(process.argv[2]);
const tag = path.basename(candPath, '.glb').replace('model-', '');
const want = new RegExp(process.argv[3] || '^Gluteus_(maximus_muscle\\.r|medius_muscle\\.l)_');
const A = G.readGlb(path.join(root, 'input', 'model.glb')), B = G.readGlb(candPath);
const W = G.worldMatrices(A.json);
const nameOf = (ni) => A.json.meshes[A.json.nodes[ni].mesh].name;
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };

const targetNodes = new Set(); A.json.nodes.forEach((n, i) => { if (n.mesh != null && want.test(nameOf(i))) targetNodes.add(i); });
log(`== GLUTEAL INVESTIGATION: ${path.relative(root, candPath)} vs original; muscles: ${[...targetNodes].map(nameOf).map(n => n.replace(/_Generated.*/, '')).join(', ')} ==`);
const bonePred = (ni, nm, mat) => X.BONE_MATS.has(mat);
const mPred = (ni, nm, mat) => mat === 'Muscles.001' && targetNodes.has(ni);
const bA = X.collect(A.json, A.bin, W, bonePred), bB = X.collect(B.json, B.bin, W, bonePred);
const mA = X.collect(A.json, A.bin, W, mPred), mB = X.collect(B.json, B.bin, W, mPred);
const gA = X.makeGrid(bA.P3, bA.n, bA.ids), gB = X.makeGrid(bB.P3, bB.n, bB.ids);

function approx(g, S, M, i) {
  const x = M.P3[i * 3], y = M.P3[i * 3 + 1], z = M.P3[i * 3 + 2], r = X.nearest(g, x, y, z, 10);
  if (r.i < 0) return { depth: 0, dist: NaN, node: -1 };
  const d = (x - S.P3[r.i * 3]) * S.N3[r.i * 3] + (y - S.P3[r.i * 3 + 1]) * S.N3[r.i * 3 + 1] + (z - S.P3[r.i * 3 + 2]) * S.N3[r.i * 3 + 2];
  return { depth: -d, dist: r.d, node: S.ids[r.i], bi: r.i };
}
const rows = [];
for (let i = 0; i < mA.n; i++) {
  const a = approx(gA, bA, mA, i), b = approx(gB, bB, mB, i);
  rows.push({ i, node: mA.ids[i], vidx: mA.vidx[i], prim: mA.prim[i], a, b });
}
const cnt = (f) => rows.filter(f).length;
log(`belly vertices: ${rows.length}`);
log(`approximate method (nearest bone vertex normal): inside > 0.5 mm: before ${cnt(r => r.a.depth > 0.0005)}, after ${cnt(r => r.b.depth > 0.0005)};  > 5 mm: before ${cnt(r => r.a.depth > 0.005)}, after ${cnt(r => r.b.depth > 0.005)};  > 20 mm: before ${cnt(r => r.a.depth > 0.02)}, after ${cnt(r => r.b.depth > 0.02)}`);

// ---- exact geometry
function worldTris(S, ni) {
  const mesh = S.json.meshes[S.json.nodes[ni].mesh], M = W[ni], out = [];
  for (const p of mesh.primitives) {
    const pos = G.readVec3(S.json, S.bin, p.attributes.POSITION), l = G.accessorLayout(S.json, p.indices), a = l.a, T = new Float64Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) { const w = G.xformPoint(M, pos[i], pos[i + 1], pos[i + 2]); T[i] = w[0]; T[i + 1] = w[1]; T[i + 2] = w[2]; }
    const sz = { 5121: 1, 5123: 2, 5125: 4 }[a.componentType];
    for (let k = 0; k < a.count; k += 3) {
      const rd = (j) => sz === 4 ? S.bin.readUInt32LE(l.start + (k + j) * 4) : sz === 2 ? S.bin.readUInt16LE(l.start + (k + j) * 2) : S.bin[l.start + k + j];
      const i0 = rd(0), i1 = rd(1), i2 = rd(2);
      out.push([T[i0 * 3], T[i0 * 3 + 1], T[i0 * 3 + 2], T[i1 * 3], T[i1 * 3 + 1], T[i1 * 3 + 2], T[i2 * 3], T[i2 * 3 + 1], T[i2 * 3 + 2]]);
    }
  }
  return out;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function closestOnTri(p, t) { // Ericson, Real-Time Collision Detection
  const a = [t[0], t[1], t[2]], b = [t[3], t[4], t[5]], c = [t[6], t[7], t[8]];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}
function rayHits(p, dir, t) { // Moller-Trumbore, forward hits only
  const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
  const h = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]], a = dot(e1, h);
  if (Math.abs(a) < 1e-14) return false;
  const f = 1 / a, s = [p[0] - t[0], p[1] - t[1], p[2] - t[2]], u = f * dot(s, h); if (u < 0 || u > 1) return false;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = f * dot(dir, q); if (v < 0 || u + v > 1) return false;
  return f * dot(e2, q) > 1e-9;
}
const triCache = new Map();
const tris = (S, which, ni) => { const k = which + ni; if (!triCache.has(k)) triCache.set(k, worldTris(S, ni)); return triCache.get(k); };
function exact(S, which, ni, p) {
  const T = tris(S, which, ni); let best = Infinity, sgn = 1, cq = null;
  for (const t of T) {
    const q = closestOnTri(p, t), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (d < best) { best = d; cq = q; const n = (() => { const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]]; return [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; })(); sgn = dot(sub(p, q), n) >= 0 ? 1 : -1; }
  }
  const dir = [0.5774, 0.5774 * 1.07, 0.5774 * 0.93]; let hits = 0; for (const t of T) if (rayHits(p, dir, t)) hits++;
  return { signed: sgn * best, parityInside: hits % 2 === 1, dist: best };
}

// worst vertices by the approximate method after (and any with large before)
const pick = rows.slice().sort((x, y) => Math.max(y.b.depth, y.a.depth) - Math.max(x.b.depth, x.a.depth)).slice(0, 25).filter(r => Math.max(r.a.depth, r.b.depth) > 0.005);
const csv = ['muscle,prim,vertex,approx_depth_before_mm,approx_depth_after_mm,nearest_bone_before,nearest_bone_after,nearest_vertex_dist_before_mm,nearest_vertex_dist_after_mm,exact_signed_before_mm,exact_signed_after_mm,parity_inside_before,parity_inside_after,pos_before_xyz,pos_after_xyz'];
let realAfter = 0, artAfter = 0;
for (const r of pick) {
  const pb = [mA.P3[r.i * 3], mA.P3[r.i * 3 + 1], mA.P3[r.i * 3 + 2]], pa = [mB.P3[r.i * 3], mB.P3[r.i * 3 + 1], mB.P3[r.i * 3 + 2]];
  const ea = r.a.node >= 0 ? exact(A, 'A', r.a.node, pb) : null, eb = r.b.node >= 0 ? exact(B, 'B', r.b.node, pa) : null;
  const real = eb && eb.signed < -0.001 && eb.parityInside; if (eb) { if (real) realAfter++; else artAfter++; }
  csv.push([nameOf(r.node).replace(/_Generated.*/, ''), r.prim, r.vidx, (r.a.depth * 1000).toFixed(2), (r.b.depth * 1000).toFixed(2), r.a.node >= 0 ? nameOf(r.a.node).replace(/_Generated.*|_Cone.*/, '') : '', r.b.node >= 0 ? nameOf(r.b.node).replace(/_Generated.*|_Cone.*/, '') : '', (r.a.dist * 1000).toFixed(2), (r.b.dist * 1000).toFixed(2), ea ? (ea.signed * 1000).toFixed(2) : '', eb ? (eb.signed * 1000).toFixed(2) : '', ea ? ea.parityInside : '', eb ? eb.parityInside : '', pb.map(v => v.toFixed(4)).join(' '), pa.map(v => v.toFixed(4)).join(' ')].join(','));
}
fs.writeFileSync(path.join(root, 'output', `gluteal-dump-${tag}.csv`), csv.join('\n') + '\n');
log(`\nworst ${pick.length} vertices (approximate depth > 5 mm before or after) written to output/gluteal-dump-${tag}.csv`);
log('muscle / bone nearest-vertex  approx depth before -> after (mm) | exact signed distance to bone SURFACE before -> after (mm; negative = inside) | ray-parity inside before/after');
for (const line of csv.slice(1, 13)) { const c = line.split(','); log(`  ${c[0].slice(0, 22).padEnd(22)} v${c[2].padEnd(6)} ${c[6].slice(0, 22).padEnd(22)} approx ${c[3]} -> ${c[4]} | exact ${c[9]} -> ${c[10]} | parity ${c[11]}/${c[12]}`); }
log(`\nof these ${pick.length} vertices: confirmed inside bone after (exact signed < -1 mm AND parity inside): ${realAfter}; not confirmed (artifact of the nearest-vertex method): ${artAfter}`);
// population level, exact test on a random 300-vertex subset of all belly vertices
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const subset = []; for (let k = 0; k < 300; k++) subset.push(rows[Math.floor(rnd() * rows.length)]);
let insB = 0, insA = 0, apxB = 0, apxA = 0, withBone = 0;
for (const r of subset) {
  if (r.a.node < 0 || r.b.node < 0) continue; withBone++;
  const pb = [mA.P3[r.i * 3], mA.P3[r.i * 3 + 1], mA.P3[r.i * 3 + 2]], pa = [mB.P3[r.i * 3], mB.P3[r.i * 3 + 1], mB.P3[r.i * 3 + 2]];
  if (exact(A, 'A', r.a.node, pb).signed < -0.0005) insB++; if (exact(B, 'B', r.b.node, pa).signed < -0.0005) insA++;
  if (r.a.depth > 0.0005) apxB++; if (r.b.depth > 0.0005) apxA++;
}
log(`random 300-vertex subset (${withBone} with a bone nearby): exact inside > 0.5 mm: before ${insB}, after ${insA};  same vertices by the approximate method: before ${apxB}, after ${apxA}`);
fs.writeFileSync(path.join(root, 'output', `gluteal-investigation-${tag}.txt`), lines.join('\n') + '\n');
