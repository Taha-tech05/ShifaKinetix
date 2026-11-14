// Phase 5: full-body deformation in WORLD space -> output/model-female.glb, plus geometry report.
// Usage: node scripts/full.cjs   (run from female-model-test/)
const fs = require('fs');
const path = require('path');
const G = require('./glb.cjs');
const root = path.join(__dirname, '..');
const PR = JSON.parse(fs.readFileSync(path.join(root, 'params.json'), 'utf8'));
const P = PR.full;
const SRC = path.join(root, 'input', 'model.glb');
const OUT = path.join(root, 'output', 'model-female.glb');
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };

// ---------------- derived parameters (one consistent set) ----------------
const A = P.anthropometry;
const S = A.stature_mm.female / A.stature_mm.male;                        // uniform scale
const ratioShoulder = A.biacromial_breadth_mm.female / A.biacromial_breadth_mm.male;
const ratioHip = A.hip_breadth_mm.female / A.hip_breadth_mm.male;
const Rs = ratioShoulder / S, Rh = ratioHip / S;                           // RESIDUAL breadth factors
const As = Rs - 1, Ah = Rh - 1;
const cMuscle = (r) => Math.sqrt(r / S) / S;                               // RESIDUAL linear cross-section factor
const cUpper = cMuscle(P.muscle.femaleToMaleMuscleMassRatio.upperBody), cLower = cMuscle(P.muscle.femaleToMaleMuscleMassRatio.lowerBody);
const L = P.landmarksWorldY, MID = P.midlineX;
const H0 = P.hipLateralFalloffAbsX.full, H1 = P.hipLateralFalloffAbsX.zero;
log('== DERIVED PARAMETERS (all inputs are PLACEHOLDER / UNVERIFIED unless params.json says otherwise) ==');
log(`uniform stature scale s = ${A.stature_mm.female}/${A.stature_mm.male} = ${S.toFixed(4)}`);
log(`shoulder: total ratio ${ratioShoulder.toFixed(4)} -> residual after stature = ${Rs.toFixed(4)}   (total = s x residual = ${(S * Rs).toFixed(4)})`);
log(`hip:      total ratio ${ratioHip.toFixed(4)} -> residual after stature = ${Rh.toFixed(4)}   (total = s x residual = ${(S * Rh).toFixed(4)})`);
log(`shoulder:hip breadth ratio male ${(A.biacromial_breadth_mm.male / A.hip_breadth_mm.male).toFixed(3)} -> female ${(A.biacromial_breadth_mm.female / A.hip_breadth_mm.female).toFixed(3)}`);
log(`muscle residual cross-section factor: upper ${cUpper.toFixed(4)}, lower ${cLower.toFixed(4)} (total linear = s x residual)`);

const smooth = (e0, e1, x) => { let t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const ph = (y) => smooth(L.knee, L.hip, y) * (1 - smooth(L.hip, L.waist, y));
const ps = (y) => smooth(L.waist, L.shoulder, y) * (1 - smooth(L.shoulder, L.neck, y));
const fx = (x, y) => 1 + Ah * ph(y) * (1 - smooth(H0, H1, Math.abs(x - MID))) + As * ps(y);

// body deformation (muscle cross-section step is applied first when cs is given)
function F(x, y, z, cs, cw, out) {
  if (cs) {
    const dx = x - cs.c0, dy = y - cs.c1, dz = z - cs.c2;
    const s = dx * cs.a0 + dy * cs.a1 + dz * cs.a2;
    let t = (s - cs.tmin) * cs.inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const k = 1 - cs.amt * cw * (P.muscle.crossSectionEndTaper ? Math.sin(Math.PI * t) : 1);
    x = cs.c0 + s * cs.a0 + k * (dx - s * cs.a0);
    y = cs.c1 + s * cs.a1 + k * (dy - s * cs.a1);
    z = cs.c2 + s * cs.a2 + k * (dz - s * cs.a2);
  }
  out[0] = MID + S * fx(x, y) * (x - MID); out[1] = S * y; out[2] = S * z;
}

// ---------------- load ----------------
const { json, bin } = G.readGlb(SRC);
const W = G.worldMatrices(json);
const newJson = JSON.parse(JSON.stringify(json));
const newBin = Buffer.from(bin);
const mats = json.materials.map(m => m.name);
const BONE_MATS = new Set(['Bone', 'Cartilage', 'Cartilage.001', 'Cartilage.002', 'Suture']);
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];

function principalAxis(pts, n) {
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += pts[i * 3 + k];
  for (let k = 0; k < 3; k++) mean[k] /= n;
  const C = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = pts[i * 3] - mean[0], y = pts[i * 3 + 1] - mean[1], z = pts[i * 3 + 2] - mean[2];
    C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z;
  }
  let v = [0.577, 0.577, 0.577];
  for (let it = 0; it < 100; it++) {
    const w = [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[1] * v[0] + C[3] * v[1] + C[4] * v[2], C[2] * v[0] + C[4] * v[1] + C[5] * v[2]];
    const l = Math.hypot(...w); v = w.map(a => a / l);
  }
  return { axis: v, mean };
}

// pre-count bone vertices (for the nearest-bone grids)
let nBone = 0, nodesWithMesh = 0;
json.nodes.forEach((n) => { if (n.mesh == null) return; nodesWithMesh++; for (const p of json.meshes[n.mesh].primitives) if (BONE_MATS.has(mats[p.material])) nBone += json.accessors[p.attributes.POSITION].count; });
const bone = { before: { p: new Float32Array(nBone * 3), n: new Float32Array(nBone * 3) }, after: { p: new Float32Array(nBone * 3), n: new Float32Array(nBone * 3) } };
let bi = 0;

// ---- contact anchoring: muscle vertices that touch bone (original geometry) keep their place under the
// cross-section scaling, so thin wrapping muscles (intercostals, serratus, iliocostalis) do not slide into/off the bone.
const CONTACT_FULL_M = 0.006, CONTACT_ZERO_M = 0.0005; // weight 0 within 0.5 mm of bone, 1 beyond 6 mm
let boneGrid = null;
{
  const bw = new Float32Array(nBone * 3); let k = 0;
  json.nodes.forEach((n, ni) => {
    if (n.mesh == null) return;
    const M = W[ni];
    for (const p of json.meshes[n.mesh].primitives) {
      if (!BONE_MATS.has(mats[p.material])) continue;
      const pos = G.readVec3(json, bin, p.attributes.POSITION);
      for (let i = 0; i < pos.length; i += 3) { const w = G.xformPoint(M, pos[i], pos[i + 1], pos[i + 2]); bw[k++] = w[0]; bw[k++] = w[1]; bw[k++] = w[2]; }
    }
  });
  boneGrid = makeGrid(bw, nBone);
}
let anchoredVerts = 0, musVerts = 0;

const records = [];            // one per node
const muscles = [];            // muscle-node samples
let globalMinDet = Infinity, globalMaxDet = -Infinity, nonFinite = 0, vtxTotal = 0;
let maxDisp = 0;
const tStart = Date.now();
const o = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0];
const E = 1e-4;

json.nodes.forEach((node, ni) => {
  if (node.mesh == null) return;
  const mesh = json.meshes[node.mesh];
  const M = W[ni], Mi = G.invertMat(M);
  const prims = mesh.primitives.map(p => ({
    p, mat: mats[p.material], pos: G.readVec3(json, bin, p.attributes.POSITION), nrm: G.readVec3(json, bin, p.attributes.NORMAL),
  }));
  for (const q of prims) {
    q.w = new Float64Array(q.pos.length);
    for (let i = 0; i < q.pos.length; i += 3) {
      const w = G.xformPoint(M, q.pos[i], q.pos[i + 1], q.pos[i + 2]);
      q.w[i] = w[0]; q.w[i + 1] = w[1]; q.w[i + 2] = w[2];
    }
    q.wa = new Float64Array(q.pos.length);
    q.isMusc = P.muscle.muscleMaterials.includes(q.mat);
    q.isBelly = q.mat === 'Muscles.001';
  }
  // muscle node: principal axis + residual cross-section amount from the belly's centroid height
  const hasBelly = prims.some(q => q.isBelly);
  let cs = null;
  if (hasBelly) {
    const mp = prims.filter(q => q.isBelly);
    const total = mp.reduce((s, q) => s + q.w.length / 3, 0);
    const stride = Math.max(1, Math.floor(total / 40000));
    const pts = []; let c = 0;
    for (const q of mp) for (let i = 0; i < q.w.length / 3; i++, c++) if (c % stride === 0) pts.push(q.w[i * 3], q.w[i * 3 + 1], q.w[i * 3 + 2]);
    const { axis, mean } = principalAxis(pts, pts.length / 3);
    let tmin = Infinity, tmax = -Infinity;
    for (const q of mp) for (let i = 0; i < q.w.length; i += 3) {
      const s = (q.w[i] - mean[0]) * axis[0] + (q.w[i + 1] - mean[1]) * axis[1] + (q.w[i + 2] - mean[2]) * axis[2];
      if (s < tmin) tmin = s; if (s > tmax) tmax = s;
    }
    const [b0, b1] = P.muscle.blendLowerToUpperWorldY, [n0, n1] = P.muscle.noChangeAboveWorldY;
    const fac = cLower + (cUpper - cLower) * smooth(b0, b1, mean[1]);
    const resid = 1 + (fac - 1) * (1 - smooth(n0, n1, mean[1]));
    cs = { a0: axis[0], a1: axis[1], a2: axis[2], c0: mean[0], c1: mean[1], c2: mean[2], tmin, inv: 1 / (tmax - tmin), amt: 1 - resid, resid };
  }
  const rec = {
    ni, name: mesh.name, nv: 0, cs,
    bbB: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], bbA: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity],
    cB: [0, 0, 0], cA: [0, 0, 0], dispMax: 0, dispSum: 0,
  };
  for (const q of prims) {
    const n = q.w.length / 3, useCs = q.isMusc ? cs : null;
    const newPos = new Float32Array(q.pos.length), newNrm = new Float32Array(q.nrm.length);
    const isBone = BONE_MATS.has(q.mat);
    for (let i = 0; i < n; i++) {
      const x = q.w[i * 3], y = q.w[i * 3 + 1], z = q.w[i * 3 + 2];
      let cwv = 1;
      if (useCs) { cwv = smooth(CONTACT_ZERO_M, CONTACT_FULL_M, nearest(boneGrid, x, y, z, 2).d); musVerts++; if (cwv < 1) anchoredVerts++; }
      F(x, y, z, useCs, cwv, o);
      // Jacobian columns (central differences)
      F(x + E, y, z, useCs, cwv, a); F(x - E, y, z, useCs, cwv, b);
      const c00 = (a[0] - b[0]) / (2 * E), c01 = (a[1] - b[1]) / (2 * E), c02 = (a[2] - b[2]) / (2 * E);
      F(x, y + E, z, useCs, cwv, a); F(x, y - E, z, useCs, cwv, b);
      const c10 = (a[0] - b[0]) / (2 * E), c11 = (a[1] - b[1]) / (2 * E), c12 = (a[2] - b[2]) / (2 * E);
      F(x, y, z + E, useCs, cwv, a); F(x, y, z - E, useCs, cwv, b);
      const c20 = (a[0] - b[0]) / (2 * E), c21 = (a[1] - b[1]) / (2 * E), c22 = (a[2] - b[2]) / (2 * E);
      // k0 = c1 x c2, k1 = c2 x c0, k2 = c0 x c1
      const k00 = c11 * c22 - c12 * c21, k01 = c12 * c20 - c10 * c22, k02 = c10 * c21 - c11 * c20;
      const k10 = c21 * c02 - c22 * c01, k11 = c22 * c00 - c20 * c02, k12 = c20 * c01 - c21 * c00;
      const k20 = c01 * c12 - c02 * c11, k21 = c02 * c10 - c00 * c12, k22 = c00 * c11 - c01 * c10;
      const det = c00 * k00 + c01 * k01 + c02 * k02;
      if (det < globalMinDet) globalMinDet = det; if (det > globalMaxDet) globalMaxDet = det;
      // normal: local -> world (Mi^T) -> deformed (cofactor) -> local (M^T)
      const nlx = q.nrm[i * 3], nly = q.nrm[i * 3 + 1], nlz = q.nrm[i * 3 + 2];
      const nw0 = Mi[0] * nlx + Mi[1] * nly + Mi[2] * nlz, nw1 = Mi[4] * nlx + Mi[5] * nly + Mi[6] * nlz, nw2 = Mi[8] * nlx + Mi[9] * nly + Mi[10] * nlz;
      let nd0 = nw0 * k00 + nw1 * k10 + nw2 * k20, nd1 = nw0 * k01 + nw1 * k11 + nw2 * k21, nd2 = nw0 * k02 + nw1 * k12 + nw2 * k22;
      if (det < 0) { nd0 = -nd0; nd1 = -nd1; nd2 = -nd2; }
      const nb0 = M[0] * nd0 + M[1] * nd1 + M[2] * nd2, nb1 = M[4] * nd0 + M[5] * nd1 + M[6] * nd2, nb2 = M[8] * nd0 + M[9] * nd1 + M[10] * nd2;
      const nlen = Math.hypot(nb0, nb1, nb2) || 1;
      newNrm[i * 3] = nb0 / nlen; newNrm[i * 3 + 1] = nb1 / nlen; newNrm[i * 3 + 2] = nb2 / nlen;
      newPos[i * 3] = Mi[0] * o[0] + Mi[4] * o[1] + Mi[8] * o[2] + Mi[12];
      newPos[i * 3 + 1] = Mi[1] * o[0] + Mi[5] * o[1] + Mi[9] * o[2] + Mi[13];
      newPos[i * 3 + 2] = Mi[2] * o[0] + Mi[6] * o[1] + Mi[10] * o[2] + Mi[14];
      q.wa[i * 3] = o[0]; q.wa[i * 3 + 1] = o[1]; q.wa[i * 3 + 2] = o[2];
      const d = Math.hypot(o[0] - x, o[1] - y, o[2] - z); if (d > rec.dispMax) rec.dispMax = d; rec.dispSum += d; rec.nv++;
      rec.cB[0] += x; rec.cB[1] += y; rec.cB[2] += z; rec.cA[0] += o[0]; rec.cA[1] += o[1]; rec.cA[2] += o[2];
      const bb = rec.bbB, ba = rec.bbA;
      if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (z < bb[2]) bb[2] = z; if (x > bb[3]) bb[3] = x; if (y > bb[4]) bb[4] = y; if (z > bb[5]) bb[5] = z;
      if (o[0] < ba[0]) ba[0] = o[0]; if (o[1] < ba[1]) ba[1] = o[1]; if (o[2] < ba[2]) ba[2] = o[2]; if (o[0] > ba[3]) ba[3] = o[0]; if (o[1] > ba[4]) ba[4] = o[1]; if (o[2] > ba[5]) ba[5] = o[2];
      if (isBone) { // world positions + world normals for the nearest-bone measurements
        bone.before.p[bi * 3] = x; bone.before.p[bi * 3 + 1] = y; bone.before.p[bi * 3 + 2] = z;
        const wn = [nw0, nw1, nw2], wl = Math.hypot(nw0, nw1, nw2) || 1;
        bone.before.n[bi * 3] = nw0 / wl; bone.before.n[bi * 3 + 1] = nw1 / wl; bone.before.n[bi * 3 + 2] = nw2 / wl;
        bone.after.p[bi * 3] = o[0]; bone.after.p[bi * 3 + 1] = o[1]; bone.after.p[bi * 3 + 2] = o[2];
        // world normal after = cofactor * nw (unit-normalised), same quantity the exported normal represents
        const an0 = nd0, an1 = nd1, an2 = nd2, al = Math.hypot(an0, an1, an2) || 1;
        bone.after.n[bi * 3] = an0 / al; bone.after.n[bi * 3 + 1] = an1 / al; bone.after.n[bi * 3 + 2] = an2 / al;
        bi++;
      }
    }
    for (let i = 0; i < newPos.length; i++) if (!Number.isFinite(newPos[i]) || !Number.isFinite(newNrm[i])) nonFinite++;
    G.writeVec3(newJson, newBin, q.p.attributes.POSITION, newPos);
    G.writeVec3(newJson, newBin, q.p.attributes.NORMAL, newNrm);
    const mm = G.minMax(newPos);
    newJson.accessors[q.p.attributes.POSITION].min = mm.min.map(Math.fround);
    newJson.accessors[q.p.attributes.POSITION].max = mm.max.map(Math.fround);
    vtxTotal += n;
  }
  for (let k = 0; k < 3; k++) { rec.cB[k] /= rec.nv; rec.cA[k] /= rec.nv; }
  if (rec.dispMax > maxDisp) maxDisp = rec.dispMax;
  records.push(rec);
  // ----- muscle samples (before/after world positions) for gap + interpenetration measurements
  if (hasBelly) {
    const all = prims;
    let tlo = Infinity, thi = -Infinity;
    const tOf = (q, i) => (q.w[i * 3] - cs.c0) * cs.a0 + (q.w[i * 3 + 1] - cs.c1) * cs.a1 + (q.w[i * 3 + 2] - cs.c2) * cs.a2;
    for (const q of all) for (let i = 0; i < q.w.length / 3; i++) { const t = tOf(q, i); if (t < tlo) tlo = t; if (t > thi) thi = t; }
    const endA = [], endB = [], belly = [];
    const span = thi - tlo, tot = all.reduce((s, q) => s + q.w.length / 3, 0);
    for (const q of all) for (let i = 0; i < q.w.length / 3; i++) {
      const t = tOf(q, i);
      if (t <= tlo + 0.08 * span) endA.push([q, i]); else if (t >= thi - 0.08 * span) endB.push([q, i]);
      if (q.isBelly) belly.push([q, i]);
    }
    const take = (arr, m) => { const st = Math.max(1, Math.floor(arr.length / m)); const r = []; for (let i = 0; i < arr.length; i += st) r.push(arr[i]); return r; };
    const pack = (arr) => { const B = new Float32Array(arr.length * 3), Af = new Float32Array(arr.length * 3); arr.forEach(([q, i], k) => { for (let c = 0; c < 3; c++) { B[k * 3 + c] = q.w[i * 3 + c]; Af[k * 3 + c] = q.wa[i * 3 + c]; } }); return { B, A: Af, n: arr.length }; };
    muscles.push({ ni, name: mesh.name, resid: cs.resid, endA: pack(take(endA, 200)), endB: pack(take(endB, 200)), belly: pack(take(belly, 300)), centroidY: cs.c1 });
  }
});
log(`\ndeformed ${vtxTotal.toLocaleString()} vertices in ${nodesWithMesh} nodes, ${((Date.now() - tStart) / 1000).toFixed(0)} s`);
log(`contact anchoring: ${anchoredVerts.toLocaleString()} of ${musVerts.toLocaleString()} muscle vertices lie within ${CONTACT_FULL_M * 1000} mm of bone and get a reduced cross-section shrink (weight 0 at <= ${CONTACT_ZERO_M * 1000} mm)`);
G.writeGlb(OUT, newJson, newBin);
log(`wrote ${OUT}`);

// ---------------- symmetry of the deformation function itself ----------------
let symErr = 0;
{
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const p1 = [0, 0, 0], p2 = [0, 0, 0];
  for (let i = 0; i < 200000; i++) {
    const x = (rnd() - 0.5) * 0.7, y = rnd() * 1.75, z = (rnd() - 0.5) * 0.3;
    F(x, y, z, null, 1, p1); F(2 * MID - x, y, z, null, 1, p2);
    symErr = Math.max(symErr, Math.abs(p1[0] - (2 * MID - p2[0])), Math.abs(p1[1] - p2[1]), Math.abs(p1[2] - p2[2]));
  }
}
log('\n== SYMMETRY ==');
log(`deformation function, 200,000 random points: max |F(mirror p) - mirror(F(p))| = ${(symErr * 1000).toExponential(2)} mm`);
const sideKey = (n) => n.replace(/\.[lr](\.\d+)?_.*$/, (m) => m.replace(/^\.[lr]/, '.#'));
const byKey = new Map();
for (const r of records) { const m = r.name.match(/\.([lr])(\.\d+)?_/); if (!m) continue; const k = sideKey(r.name); (byKey.get(k) || byKey.set(k, {}).get(k))[m[1]] = r; }
const mirrorBox = (bb) => [-bb[3], bb[1], bb[2], -bb[0], bb[4], bb[5]];
let nPairs = 0, worstB = 0, worstA = 0, worstCB = 0, worstCA = 0, worstNameA = '', worstIntro = 0, worstIntroName = '';
for (const pr of byKey.values()) {
  if (!pr.l || !pr.r) continue; nPairs++;
  const dB = Math.max(...pr.l.bbB.map((v, i) => Math.abs(v - mirrorBox(pr.r.bbB)[i]))) * 1000, dA = Math.max(...pr.l.bbA.map((v, i) => Math.abs(v - mirrorBox(pr.r.bbA)[i]))) * 1000;
  const cB = Math.hypot(pr.l.cB[0] + pr.r.cB[0], pr.l.cB[1] - pr.r.cB[1], pr.l.cB[2] - pr.r.cB[2]) * 1000, cA = Math.hypot(pr.l.cA[0] + pr.r.cA[0], pr.l.cA[1] - pr.r.cA[1], pr.l.cA[2] - pr.r.cA[2]) * 1000;
  worstB = Math.max(worstB, dB); if (dA > worstA) { worstA = dA; worstNameA = pr.l.name; }
  if (dA - dB > worstIntro) { worstIntro = dA - dB; worstIntroName = pr.l.name; }
  worstCB = Math.max(worstCB, cB); worstCA = Math.max(worstCA, cA);
}
log(`${nPairs} left/right mesh pairs (matched by name): worst bbox asymmetry before ${worstB.toFixed(3)} mm, after ${worstA.toFixed(3)} mm (${worstNameA.slice(0, 40)})`);
log(`largest asymmetry INTRODUCED by the deformation (after - before, per pair): ${worstIntro.toFixed(3)} mm (${worstIntroName.slice(0, 40)})`);
log(`worst vertex-centroid asymmetry before ${worstCB.toFixed(3)} mm, after ${worstCA.toFixed(3)} mm`);
log(`(centroids of meshes whose left/right vertex sets differ, e.g. Scapula 303,670 vs 12,751 verts, carry source asymmetry that exists before the deformation)`);

// ---------------- 30 meshes that changed most (stature scale factored out) ----------------
log('\n== 30 MESHES CHANGED MOST (beyond the uniform stature scale) ==');
for (const r of records) {
  let sz = 0;
  for (let k = 0; k < 3; k++) { const sb = r.bbB[k + 3] - r.bbB[k]; if (sb > 1e-4) sz = Math.max(sz, Math.abs((r.bbA[k + 3] - r.bbA[k]) / (S * sb) - 1) * 100); }
  const maxSize = Math.max(r.bbB[3] - r.bbB[0], r.bbB[4] - r.bbB[1], r.bbB[5] - r.bbB[2], 1e-6);
  r.sizeResid = sz;
  r.shiftMm = Math.hypot(r.cA[0] - S * r.cB[0], r.cA[1] - S * r.cB[1], r.cA[2] - S * r.cB[2]) * 1000;
  r.score = Math.max(sz, r.shiftMm / 1000 / maxSize * 100);
}
const scores = records.map(r => r.score), mean = scores.reduce((x, y) => x + y, 0) / scores.length, sd = Math.sqrt(scores.reduce((x, y) => x + (y - mean) ** 2, 0) / scores.length);
log(`all ${records.length} meshes: mean score ${mean.toFixed(2)} %, sd ${sd.toFixed(2)}, median ${scores.slice().sort((x, y) => x - y)[Math.floor(scores.length / 2)].toFixed(2)}; outlier flag = score > mean + 3 sd (${(mean + 3 * sd).toFixed(2)} %)`);
log('score = max(bbox-size change vs uniform-scaled original in %, centroid shift / mesh size in %)');
log('rank'.padEnd(5) + 'mesh'.padEnd(54) + 'size%'.padStart(8) + 'shift mm'.padStart(10) + 'maxDisp mm'.padStart(11) + '  flag');
records.slice().sort((x, y) => y.score - x.score).slice(0, 30).forEach((r, i) => log(String(i + 1).padEnd(5) + r.name.slice(0, 52).padEnd(54) + r.sizeResid.toFixed(2).padStart(8) + r.shiftMm.toFixed(2).padStart(10) + (r.dispMax * 1000).toFixed(1).padStart(11) + (r.score > mean + 3 * sd ? '  OUTLIER' : '')));
log(`outliers overall: ${records.filter(r => r.score > mean + 3 * sd).length}`);

// ---------------- nearest-bone grid ----------------
function makeGrid(P3, N) {
  const cell = 0.005, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const v = P3[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const dim = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 1);
  const head = new Int32Array(dim[0] * dim[1] * dim[2]).fill(-1), next = new Int32Array(N);
  const cellOf = (x, y, z) => [Math.floor((x - lo[0]) / cell), Math.floor((y - lo[1]) / cell), Math.floor((z - lo[2]) / cell)];
  for (let i = 0; i < N; i++) { const c = cellOf(P3[i * 3], P3[i * 3 + 1], P3[i * 3 + 2]); const id = (c[2] * dim[1] + c[1]) * dim[0] + c[0]; next[i] = head[id]; head[id] = i; }
  return { P3, head, next, lo, dim, cell, cellOf };
}
function nearest(g, x, y, z, maxR = 16) {
  const [cx, cy, cz] = g.cellOf(x, y, z), { dim, head, next, P3, cell } = g;
  let best = Infinity, bi2 = -1;
  for (let r = 0; r <= maxR; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue;
      const X = cx + dx, Y = cy + dy, Z = cz + dz;
      if (X < 0 || Y < 0 || Z < 0 || X >= dim[0] || Y >= dim[1] || Z >= dim[2]) continue;
      for (let i = head[(Z * dim[1] + Y) * dim[0] + X]; i !== -1; i = next[i]) {
        const d = (P3[i * 3] - x) ** 2 + (P3[i * 3 + 1] - y) ** 2 + (P3[i * 3 + 2] - z) ** 2;
        if (d < best) { best = d; bi2 = i; }
      }
    }
    if (bi2 >= 0 && Math.sqrt(best) <= r * cell) break;
  }
  return { d: Math.sqrt(best), i: bi2 };
}
const PEN_EPS = 0.0005; // 0.5 mm below the nearest bone-vertex tangent plane counts as inside
function measure(state) {
  const g = makeGrid(bone[state].p, nBone), nr = bone[state].n;
  const out = [];
  for (const m of muscles) {
    const pick = state === 'before' ? 'B' : 'A';
    const gap = (set) => { let mn = Infinity; for (let i = 0; i < set.n; i++) { const r = nearest(g, set[pick][i * 3], set[pick][i * 3 + 1], set[pick][i * 3 + 2]); if (r.d < mn) mn = r.d; } return mn; };
    let pen = 0, depthSum = 0, depthMax = 0, near = 0;
    const bel = m.belly;
    for (let i = 0; i < bel.n; i++) {
      const x = bel[pick][i * 3], y = bel[pick][i * 3 + 1], z = bel[pick][i * 3 + 2];
      const r = nearest(g, x, y, z, 6); if (r.i < 0) continue; near++;
      const d = (x - g.P3[r.i * 3]) * nr[r.i * 3] + (y - g.P3[r.i * 3 + 1]) * nr[r.i * 3 + 1] + (z - g.P3[r.i * 3 + 2]) * nr[r.i * 3 + 2];
      if (d < -PEN_EPS) { pen++; depthSum += -d; if (-d > depthMax) depthMax = -d; }
    }
    out.push({ gapA: gap(m.endA), gapB: gap(m.endB), pen, near, depthMean: pen ? depthSum / pen : 0, depthMax });
  }
  return out;
}
log('\n(measuring nearest-bone distances, before then after ...)');
const mb = measure('before'), ma = measure('after');

const csv = ['muscle,resid_cross_section,gapA_before_mm,gapA_after_mm,deltaA_mm,gapB_before_mm,gapB_after_mm,deltaB_mm,pen_frac_before,pen_frac_after,pen_meandepth_before_mm,pen_meandepth_after_mm,pen_maxdepth_before_mm,pen_maxdepth_after_mm'];
const rows = muscles.map((m, i) => ({
  name: m.name, resid: m.resid, gA0: mb[i].gapA * 1000, gA1: ma[i].gapA * 1000, gB0: mb[i].gapB * 1000, gB1: ma[i].gapB * 1000,
  pf0: mb[i].near ? mb[i].pen / mb[i].near : 0, pf1: ma[i].near ? ma[i].pen / ma[i].near : 0, pd0: mb[i].depthMean * 1000, pd1: ma[i].depthMean * 1000, px0: mb[i].depthMax * 1000, px1: ma[i].depthMax * 1000,
}));
for (const r of rows) csv.push([r.name, r.resid.toFixed(4), r.gA0.toFixed(2), r.gA1.toFixed(2), (r.gA1 - r.gA0).toFixed(2), r.gB0.toFixed(2), r.gB1.toFixed(2), (r.gB1 - r.gB0).toFixed(2), r.pf0.toFixed(4), r.pf1.toFixed(4), r.pd0.toFixed(2), r.pd1.toFixed(2), r.px0.toFixed(2), r.px1.toFixed(2)].join(','));
fs.writeFileSync(path.join(root, 'output', 'muscle-bone-metrics.csv'), csv.join('\n') + '\n');

const fin = (x) => Number.isFinite(x);
const deltas = rows.flatMap(r => [{ n: r.name, end: 'A', b: r.gA0, a: r.gA1 }, { n: r.name, end: 'B', b: r.gB0, a: r.gB1 }]).filter(d => fin(d.b) && fin(d.a) && d.b < 60 && d.a < 60);
const dl = deltas.map(d => d.a - d.b).sort((x, y) => x - y);
const q = (p) => dl[Math.min(dl.length - 1, Math.floor(p * dl.length))];
log(`\n== MUSCLE-TO-BONE ATTACHMENT GAPS (${muscles.length} muscles, 2 ends each; gap = min distance from the muscle's end 8% of vertices to the nearest bone vertex) ==`);
log(`ends where a bone is within 60 mm both before and after: ${deltas.length} of ${muscles.length * 2}`);
log(`change in gap (after - before), mm:  min ${dl[0].toFixed(2)}   p10 ${q(0.1).toFixed(2)}   median ${q(0.5).toFixed(2)}   p90 ${q(0.9).toFixed(2)}   max ${dl[dl.length - 1].toFixed(2)}   mean ${(dl.reduce((x, y) => x + y, 0) / dl.length).toFixed(2)}`);
log(`gap before: median ${deltas.map(d => d.b).sort((x, y) => x - y)[Math.floor(deltas.length / 2)].toFixed(2)} mm;  gap after: median ${deltas.map(d => d.a).sort((x, y) => x - y)[Math.floor(deltas.length / 2)].toFixed(2)} mm`);
log(`ends whose gap grew by > 1 mm: ${dl.filter(v => v > 1).length}; > 2 mm: ${dl.filter(v => v > 2).length}; > 5 mm: ${dl.filter(v => v > 5).length}`);
log('20 largest increases (mm):');
deltas.sort((x, y) => (y.a - y.b) - (x.a - x.b)).slice(0, 20).forEach(d => log(`  ${d.n.slice(0, 50).padEnd(52)} end ${d.end}  ${d.b.toFixed(2)} -> ${d.a.toFixed(2)}   (${(d.a - d.b >= 0 ? '+' : '') + (d.a - d.b).toFixed(2)})`));
log('Pilot shoulder muscles (per-muscle numbers; full table in output/muscle-bone-metrics.csv):');
for (const r of rows.filter(r => /^(Acromial_part|Clavicular_part_of_deltoid|Scapular_part_of_deltoid|Supraspinatus|Infraspinatus|Subscapular|Teres_(minor|major))/.test(r.name))) log(`  ${r.name.slice(0, 44).padEnd(46)} endA ${r.gA0.toFixed(2)} -> ${r.gA1.toFixed(2)}   endB ${r.gB0.toFixed(2)} -> ${r.gB1.toFixed(2)}`);

log('\n== BONE / MUSCLE INTERPENETRATION (belly samples; inside = more than 0.5 mm behind the nearest bone vertex\'s tangent plane) ==');
const sum = (arr, f) => arr.reduce((x, y) => x + f(y), 0);
const penB = sum(mb, v => v.pen), penA = sum(ma, v => v.pen), nearB = sum(mb, v => v.near), nearA = sum(ma, v => v.near);
log(`sampled belly vertices with a bone vertex within 30 mm: before ${nearB}, after ${nearA}`);
log(`fraction inside bone: before ${(penB / nearB * 100).toFixed(2)} %, after ${(penA / nearA * 100).toFixed(2)} %`);
log(`mean depth of the inside ones: before ${(sum(mb, v => v.depthMean * v.pen) / Math.max(1, penB) * 1000).toFixed(2)} mm, after ${(sum(ma, v => v.depthMean * v.pen) / Math.max(1, penA) * 1000).toFixed(2)} mm;  max depth before ${(Math.max(...mb.map(v => v.depthMax)) * 1000).toFixed(2)} mm, after ${(Math.max(...ma.map(v => v.depthMax)) * 1000).toFixed(2)} mm`);
const dpen = rows.map((r, i) => ({ n: r.name, d: r.pf1 - r.pf0, b: r.pf0, a: r.pf1 })).sort((x, y) => y.d - x.d).slice(0, 10);
log('10 muscles whose inside-bone fraction rose most:');
dpen.forEach(d => log(`  ${d.n.slice(0, 50).padEnd(52)} ${(d.b * 100).toFixed(1)} % -> ${(d.a * 100).toFixed(1)} %`));

log('\n== NUMERIC SANITY ==');
log(`Jacobian determinant over all ${vtxTotal.toLocaleString()} vertices: min ${globalMinDet.toFixed(4)}, max ${globalMaxDet.toFixed(4)} (must be > 0: no folding; uniform scale alone would give ${(S ** 3).toFixed(4)})`);
log(`non-finite values written: ${nonFinite}`);
log(`largest single-vertex displacement: ${(maxDisp * 1000).toFixed(1)} mm (includes the uniform scale)`);
fs.writeFileSync(path.join(root, 'output', 'full-report.txt'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(root, 'output', 'full-derived.json'), JSON.stringify({ status: 'PLACEHOLDER - pending doctor/anatomist validation', S, Rs, Rh, cUpper, cLower, ratioShoulder, ratioHip }, null, 2));
