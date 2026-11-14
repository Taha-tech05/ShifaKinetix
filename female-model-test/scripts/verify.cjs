// Structural check: candidate GLB vs original. Usage: node scripts/verify.cjs [candidate.glb]
const path = require('path');
const fs = require('fs');
const G = require('./glb.cjs');
const root = path.join(__dirname, '..');
const cand = process.argv[2] || path.join(root, 'output', 'model-pilot.glb');
const A = G.readGlb(path.join(root, 'input', 'model.glb')), B = G.readGlb(cand);
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };
let fail = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = (label, ok, extra = '') => { log(`${ok ? 'IDENTICAL' : 'DIFFERENT '}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) fail++; };
const prims = (j) => j.meshes.flatMap(m => m.primitives);

log(`== STRUCTURE: input/model.glb vs ${path.relative(root, cand)} ==`);
check('node names', same(A.json.nodes.map(n => n.name), B.json.nodes.map(n => n.name)), `${A.json.nodes.length}`);
check('mesh names', same(A.json.meshes.map(m => m.name), B.json.meshes.map(m => m.name)), `${A.json.meshes.length}`);
check('node transforms / children', same(A.json.nodes, B.json.nodes));
check('scenes', same(A.json.scenes, B.json.scenes));
check('primitive count', prims(A.json).length === prims(B.json).length, `${prims(A.json).length}`);
check('primitive attributes / indices / material / mode', same(prims(A.json), prims(B.json)));
const vc = (j) => prims(j).map(p => j.accessors[p.attributes.POSITION].count);
check('vertex count per primitive', same(vc(A.json), vc(B.json)), `sum ${vc(A.json).reduce((a, b) => a + b, 0)}`);
check('index count per primitive', same(prims(A.json).map(p => A.json.accessors[p.indices].count), prims(B.json).map(p => B.json.accessors[p.indices].count)));
check('materials', same(A.json.materials, B.json.materials));
check('extensionsUsed / Required', same([A.json.extensionsUsed, A.json.extensionsRequired], [B.json.extensionsUsed, B.json.extensionsRequired]));
check('bufferViews', same(A.json.bufferViews, B.json.bufferViews));
check('BIN chunk length', A.bin.length === B.bin.length);

// accessors: only POSITION min/max of modified primitives may differ
const posAcc = new Set(prims(A.json).map(p => p.attributes.POSITION));
let minMaxDiff = 0, otherAccDiff = 0;
A.json.accessors.forEach((a, i) => {
  const b = B.json.accessors[i];
  const strip = (x) => { const { min, max, ...r } = x; return r; };
  if (!same(strip(a), strip(b))) otherAccDiff++;
  if (!same([a.min, a.max], [b.min, b.max])) { if (posAcc.has(i)) minMaxDiff++; else otherAccDiff++; }
});
check('accessor fields other than POSITION min/max', otherAccDiff === 0, `${otherAccDiff} differ`);
log(`INFO       POSITION accessors with changed min/max: ${minMaxDiff}`);

// byte-level: classify each primitive as changed/unchanged; every other byte range must be identical
let changedPrims = 0, changedPos = 0, changedNrm = 0, uvOrIdxChanged = 0, unchangedButDiffers = 0;
const touched = [];
for (const p of prims(A.json)) {
  const rng = (ai) => { const l = G.accessorLayout(A.json, ai); return [l.start, l.start + l.a.count * l.stride]; };
  const [p0, p1] = rng(p.attributes.POSITION), [n0, n1] = rng(p.attributes.NORMAL);
  const dPos = Buffer.compare(A.bin.subarray(p0, p1), B.bin.subarray(p0, p1)) !== 0;
  const dNrm = Buffer.compare(A.bin.subarray(n0, n1), B.bin.subarray(n0, n1)) !== 0;
  if (dPos) changedPos++; if (dNrm) changedNrm++; if (dPos || dNrm) { changedPrims++; touched.push([p0, p1], [n0, n1]); }
  if (dNrm && !dPos) unchangedButDiffers++;
  for (const k of Object.keys(p.attributes)) if (k !== 'POSITION' && k !== 'NORMAL') { const [s, e] = rng(p.attributes[k]); if (Buffer.compare(A.bin.subarray(s, e), B.bin.subarray(s, e))) uvOrIdxChanged++; }
  const l = G.accessorLayout(A.json, p.indices); const w = { 5121: 1, 5123: 2, 5125: 4 }[l.a.componentType] * l.a.count;
  if (Buffer.compare(A.bin.subarray(l.start, l.start + w), B.bin.subarray(l.start, l.start + w))) uvOrIdxChanged++;
}
check('index buffers + TEXCOORD bytes of every primitive', uvOrIdxChanged === 0);
log(`INFO       primitives with changed POSITION: ${changedPos}; changed NORMAL: ${changedNrm}; either: ${changedPrims}`);
check('no primitive has NORMAL changed while POSITION is unchanged', unchangedButDiffers === 0);
// any byte outside the touched ranges that differs?
touched.sort((a, b) => a[0] - b[0]);
let outside = 0, ti = 0;
for (let i = 0; i < A.bin.length; i++) {
  if (A.bin[i] === B.bin[i]) continue;
  while (ti < touched.length && touched[ti][1] <= i) ti++;
  if (!(ti < touched.length && touched[ti][0] <= i)) outside++;
}
check('no differing byte outside the modified POSITION/NORMAL ranges', outside === 0, `${outside} outside`);

// data sanity on modified primitives
let nonFinite = 0, badMinMax = 0, badNormal = 0, vtx = 0, worstNormalLen = 0;
for (const p of prims(B.json)) {
  const pos = G.readVec3(B.json, B.bin, p.attributes.POSITION), nrm = G.readVec3(B.json, B.bin, p.attributes.NORMAL);
  const aPos = G.readVec3(A.json, A.bin, p.attributes.POSITION);
  if (Buffer.compare(Buffer.from(pos.buffer), Buffer.from(aPos.buffer)) === 0) continue; // unchanged primitive
  vtx += pos.length / 3;
  for (const v of pos) if (!Number.isFinite(v)) nonFinite++;
  for (const v of nrm) if (!Number.isFinite(v)) nonFinite++;
  const mm = G.minMax(pos), acc = B.json.accessors[p.attributes.POSITION];
  if (!same(mm.min.map(Math.fround), acc.min) || !same(mm.max.map(Math.fround), acc.max)) badMinMax++;
  for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]); worstNormalLen = Math.max(worstNormalLen, Math.abs(l - 1)); if (Math.abs(l - 1) > 1e-3) badNormal++; }
}
check('NaN / inf in modified data', nonFinite === 0, `${nonFinite} (over ${vtx} modified vertices)`);
check('POSITION min/max equal the data (modified primitives)', badMinMax === 0, `${badMinMax} wrong`);
check('modified normals are unit length (|len-1|<1e-3)', badNormal === 0, `worst |len-1| = ${worstNormalLen.toExponential(2)}`);
log(`\nOVERALL: ${fail === 0 ? 'PASS' : fail + ' check(s) differ'}`);
fs.writeFileSync(path.join(root, 'output', path.basename(cand, '.glb').replace('model-', '') + '-verify.txt'), lines.join('\n') + '\n');
