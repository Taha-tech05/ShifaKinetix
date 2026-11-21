// Phase 4 pilot: deform the shoulder meshes in WORLD space, write output/model-pilot.glb.
// Usage: node scripts/pilot.cjs   (run from female-model-test/)
const fs = require('fs');
const path = require('path');
const G = require('./glb.cjs');
const root = path.join(__dirname, '..');
const params = JSON.parse(fs.readFileSync(path.join(root, 'params.json'), 'utf8'));
const P = params.pilot;
const SRC = path.join(root, 'input', 'model.glb');
const OUT = path.join(root, 'output', 'model-pilot.glb');
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };

const { json, bin } = G.readGlb(SRC);
const W = G.worldMatrices(json);
const newJson = JSON.parse(JSON.stringify(json));
const newBin = Buffer.from(bin);
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const mats = json.materials.map(m => m.name);
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];

// ---- select nodes
const inc = P.include.map(s => new RegExp(s));
const muscRx = P.includeAreMuscles.map(s => new RegExp(s));
const selected = [];
const matchCount = new Map(inc.map(r => [r.source, 0]));
json.nodes.forEach((n, ni) => {
  if (n.mesh == null) return;
  const name = json.meshes[n.mesh].name;
  for (const r of inc) if (r.test(name)) {
    matchCount.set(r.source, matchCount.get(r.source) + 1);
    selected.push({ ni, name, muscle: muscRx.some(m => m.test(name)) });
    break;
  }
});
log('== PILOT SELECTION ==');
for (const [k, v] of matchCount) log(`${String(v).padStart(2)} nodes  ${k}${v === 2 ? '' : '   <-- expected 2 (l+r)'}`);
log(`selected nodes: ${selected.length}, primitives: ${selected.reduce((a, s) => a + json.meshes[json.nodes[s.ni].mesh].primitives.length, 0)}`);
if ([...matchCount.values()].some(v => v !== 2)) {
  log('ABORT: a pattern did not match exactly 2 nodes');
  fs.writeFileSync(path.join(root, 'output', 'pilot-report.txt'), lines.join('\n') + '\n');
  process.exit(1);
}

// ---- principal axis (power iteration) of a set of world points
function principalAxis(pts, n) {
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += pts[i * 3 + k];
  for (let k = 0; k < 3; k++) mean[k] /= n;
  const C = [0, 0, 0, 0, 0, 0]; // xx xy xz yy yz zz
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

const stats = [];
let globalMinDet = Infinity, nonFinite = 0;
const modifiedAccessors = [];
for (const sel of selected) {
  const node = json.nodes[sel.ni], mesh = json.meshes[node.mesh];
  const M = W[sel.ni], Mi = G.invertMat(M);
  const prims = mesh.primitives.map(p => ({
    p, pos: G.readVec3(json, bin, p.attributes.POSITION), nrm: G.readVec3(json, bin, p.attributes.NORMAL),
    isMusc: sel.muscle && P.muscleMaterials.includes(mats[p.material]),
  }));
  for (const q of prims) {
    q.w = new Float64Array(q.pos.length);
    for (let i = 0; i < q.pos.length; i += 3) {
      const w = G.xformPoint(M, q.pos[i], q.pos[i + 1], q.pos[i + 2]);
      q.w[i] = w[0]; q.w[i + 1] = w[1]; q.w[i + 2] = w[2];
    }
  }
  // cross-section frame from this node's muscle primitives
  let cs = null;
  if (sel.muscle) {
    const mp = prims.filter(q => q.isMusc);
    const total = mp.reduce((a, q) => a + q.w.length / 3, 0);
    const stride = Math.max(1, Math.floor(total / 40000));
    const pts = []; let c = 0;
    for (const q of mp) for (let i = 0; i < q.w.length / 3; i++, c++) if (c % stride === 0) pts.push(q.w[i * 3], q.w[i * 3 + 1], q.w[i * 3 + 2]);
    const { axis, mean } = principalAxis(pts, pts.length / 3);
    let tmin = Infinity, tmax = -Infinity;
    for (const q of mp) for (let i = 0; i < q.w.length; i += 3) {
      const s = (q.w[i] - mean[0]) * axis[0] + (q.w[i + 1] - mean[1]) * axis[1] + (q.w[i + 2] - mean[2]) * axis[2];
      if (s < tmin) tmin = s; if (s > tmax) tmax = s;
    }
    cs = { axis, c: mean, tmin, tmax };
  }
  // the deformation: muscle cross-section scaling about its long axis, then the lateral breadth warp
  const deform = (x, y, z, useCS, out) => {
    if (useCS && cs) {
      const dx = x - cs.c[0], dy = y - cs.c[1], dz = z - cs.c[2];
      const s = dx * cs.axis[0] + dy * cs.axis[1] + dz * cs.axis[2];
      const t = (s - cs.tmin) / (cs.tmax - cs.tmin);
      const g = P.crossSectionEndTaper ? Math.sin(Math.PI * Math.min(1, Math.max(0, t))) : 1;
      const k = 1 - (1 - P.muscleCrossSectionScale) * g;
      x = cs.c[0] + s * cs.axis[0] + k * (dx - s * cs.axis[0]);
      y = cs.c[1] + s * cs.axis[1] + k * (dy - s * cs.axis[1]);
      z = cs.c[2] + s * cs.axis[2] + k * (dz - s * cs.axis[2]);
    }
    const xr = x - P.midlineX;
    const wgt = smooth(P.lateralRamp.zeroWeightAbsX, P.lateralRamp.fullWeightAbsX, Math.abs(xr));
    out[0] = P.midlineX + xr * (1 - (1 - P.shoulderBreadthScale) * wgt); out[1] = y; out[2] = z;
  };
  const a = [0, 0, 0], b = [0, 0, 0], c0 = [0, 0, 0], c1 = [0, 0, 0], c2 = [0, 0, 0], o = [0, 0, 0];
  const E = 1e-4;
  let dispMax = 0, dispSum = 0, nv = 0;
  const bbBefore = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], bbAfter = bbBefore.slice();
  for (const q of prims) {
    const n = q.w.length / 3;
    const newPos = new Float32Array(q.pos.length), newNrm = new Float32Array(q.nrm.length);
    for (let i = 0; i < n; i++) {
      const x = q.w[i * 3], y = q.w[i * 3 + 1], z = q.w[i * 3 + 2];
      deform(x, y, z, q.isMusc, o);
      // Jacobian of the deformation by central differences (columns c0,c1,c2)
      deform(x + E, y, z, q.isMusc, a); deform(x - E, y, z, q.isMusc, b); for (let k = 0; k < 3; k++) c0[k] = (a[k] - b[k]) / (2 * E);
      deform(x, y + E, z, q.isMusc, a); deform(x, y - E, z, q.isMusc, b); for (let k = 0; k < 3; k++) c1[k] = (a[k] - b[k]) / (2 * E);
      deform(x, y, z + E, q.isMusc, a); deform(x, y, z - E, q.isMusc, b); for (let k = 0; k < 3; k++) c2[k] = (a[k] - b[k]) / (2 * E);
      const k0 = cross(c1, c2), k1 = cross(c2, c0), k2 = cross(c0, c1);
      const det = c0[0] * k0[0] + c0[1] * k0[1] + c0[2] * k0[2];
      if (det < globalMinDet) globalMinDet = det;
      // normal: local -> world (M^-T), -> deformed (J^-T ~ cofactor of J), -> local (M^T)
      const nl = [q.nrm[i * 3], q.nrm[i * 3 + 1], q.nrm[i * 3 + 2]];
      const nw = [0, 1, 2].map(r => Mi[r * 4] * nl[0] + Mi[r * 4 + 1] * nl[1] + Mi[r * 4 + 2] * nl[2]);
      let nd = [0, 1, 2].map(r => nw[0] * k0[r] + nw[1] * k1[r] + nw[2] * k2[r]);
      if (det < 0) nd = nd.map(v => -v);
      const nb = [0, 1, 2].map(r => M[r * 4] * nd[0] + M[r * 4 + 1] * nd[1] + M[r * 4 + 2] * nd[2]);
      const nlen = Math.hypot(...nb) || 1;
      newNrm[i * 3] = nb[0] / nlen; newNrm[i * 3 + 1] = nb[1] / nlen; newNrm[i * 3 + 2] = nb[2] / nlen;
      const lp = G.xformPoint(Mi, o[0], o[1], o[2]);
      newPos[i * 3] = lp[0]; newPos[i * 3 + 1] = lp[1]; newPos[i * 3 + 2] = lp[2];
      const d = Math.hypot(o[0] - x, o[1] - y, o[2] - z); dispMax = Math.max(dispMax, d); dispSum += d; nv++;
      const src = [x, y, z];
      for (let k = 0; k < 3; k++) {
        bbBefore[k] = Math.min(bbBefore[k], src[k]); bbBefore[k + 3] = Math.max(bbBefore[k + 3], src[k]);
        bbAfter[k] = Math.min(bbAfter[k], o[k]); bbAfter[k + 3] = Math.max(bbAfter[k + 3], o[k]);
      }
    }
    for (const v of newPos) if (!Number.isFinite(v)) nonFinite++;
    for (const v of newNrm) if (!Number.isFinite(v)) nonFinite++;
    G.writeVec3(newJson, newBin, q.p.attributes.POSITION, newPos);
    G.writeVec3(newJson, newBin, q.p.attributes.NORMAL, newNrm);
    const mm = G.minMax(newPos); // POSITION min/max in local space, as float32 values
    newJson.accessors[q.p.attributes.POSITION].min = mm.min.map(Math.fround);
    newJson.accessors[q.p.attributes.POSITION].max = mm.max.map(Math.fround);
    modifiedAccessors.push(q.p.attributes.POSITION, q.p.attributes.NORMAL);
  }
  stats.push({ name: mesh.name, ni: sel.ni, nv, dispMax, dispMean: dispSum / nv, muscle: sel.muscle, bbBefore, bbAfter, cs });
}
G.writeGlb(OUT, newJson, newBin);
fs.writeFileSync(path.join(root, 'output', 'pilot-manifest.json'), JSON.stringify({ modifiedAccessors, nodes: selected.map(s => s.ni) }));

log('\n== PER-MESH EFFECT (WORLD space, mm) ==');
log('mesh'.padEnd(52) + 'verts'.padStart(8) + 'maxDisp'.padStart(9) + 'meanDisp'.padStart(9) + '  X-width before->after   muscle axis');
for (const s of stats) {
  const wb = (s.bbBefore[3] - s.bbBefore[0]) * 1000, wa = (s.bbAfter[3] - s.bbAfter[0]) * 1000;
  log(s.name.slice(0, 51).padEnd(52) + String(s.nv).padStart(8) + (s.dispMax * 1000).toFixed(2).padStart(9) + (s.dispMean * 1000).toFixed(2).padStart(9) + `  ${wb.toFixed(1)} -> ${wa.toFixed(1)}`.padEnd(26) + (s.cs ? s.cs.axis.map(v => v.toFixed(2)).join(',') : ''));
}
log('\n== SYMMETRY (left vs mirrored right, world bbox) ==');
const sideKey = (n) => n.replace(/\.[lr]_.*$/, '');
const byName = new Map(stats.filter(s => /\.r_/.test(s.name)).map(s => [sideKey(s.name), s]));
let worstBefore = 0, worstAfter = 0, pairs = 0;
for (const s of stats) {
  if (!/\.l_/.test(s.name)) continue;
  const r = byName.get(sideKey(s.name));
  if (!r) { log(`NO RIGHT PARTNER for ${s.name}`); continue; }
  pairs++;
  const mirror = (bb) => [-bb[3], bb[1], bb[2], -bb[0], bb[4], bb[5]];
  const diff = (A, B) => Math.max(...A.map((v, i) => Math.abs(v - mirror(B)[i])));
  const before = diff(s.bbBefore, r.bbBefore) * 1000, after = diff(s.bbAfter, r.bbAfter) * 1000;
  worstBefore = Math.max(worstBefore, before); worstAfter = Math.max(worstAfter, after);
  log(`${s.name.slice(0, 45).padEnd(46)} max bbox diff  before ${before.toFixed(3)} mm  after ${after.toFixed(3)} mm`);
}
log(`${pairs} L/R pairs; worst before ${worstBefore.toFixed(3)} mm, worst after ${worstAfter.toFixed(3)} mm`);
log(`\nmin Jacobian determinant over all deformed vertices: ${globalMinDet.toFixed(4)} (must be > 0: no folding)`);
log(`non-finite values written: ${nonFinite}`);
log(`wrote ${OUT}`);
fs.writeFileSync(path.join(root, 'output', 'pilot-report.txt'), lines.join('\n') + '\n');
