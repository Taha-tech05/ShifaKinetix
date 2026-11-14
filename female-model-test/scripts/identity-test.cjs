// Phase 2: rewrite POSITION data unchanged, save, then diff against the original.
// Usage: node scripts/identity-test.cjs   (run from female-model-test/)
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { readGlb, writeGlb, accessorLayout, readVec3, writeVec3, minMax } = require('./glb.cjs');

const root = path.join(__dirname, '..');
const IN = path.join(root, 'input', 'model.glb');
const OUT = path.join(root, 'output', 'model-identity.glb');
const REPORT = path.join(root, 'output', 'identity-report.txt');
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const src = readGlb(IN);
const { json, bin } = src;
const nB = bin.length;

// ---- 1. rewrite every POSITION accessor (once per accessor) through Float32Array, recompute min/max
const posAccs = new Set();
for (const m of json.meshes) for (const p of m.primitives) posAccs.add(p.attributes.POSITION);
const newJson = JSON.parse(JSON.stringify(json));
const newBin = Buffer.from(bin);
let minMaxChanged = 0;
for (const ai of posAccs) {
  const arr = readVec3(json, bin, ai);
  writeVec3(newJson, newBin, ai, arr);
  const mm = minMax(arr);
  if (!same(mm.min, json.accessors[ai].min) || !same(mm.max, json.accessors[ai].max)) minMaxChanged++;
  // Identity run keeps the original min/max text; a deforming run would assign mm here.
}
writeGlb(OUT, newJson, newBin);
log(`Wrote ${OUT} (${fs.statSync(OUT).size} bytes)`);

// ---- 2. diff original vs rewritten (re-read from disk)
const out = readGlb(OUT);
log('\n== DIFF: original vs identity-rewritten ==');
let fail = 0;
const check = (label, ok, extra = '') => { log(`${ok ? 'IDENTICAL' : 'DIFFERENT '}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) fail++; };

check('whole JSON chunk (parsed deep-equal)', same(json, out.json));
check('BIN chunk byte length', bin.length === out.bin.length, `${bin.length} vs ${out.bin.length}`);
const h = (b) => crypto.createHash('sha256').update(b).digest('hex');
check('BIN chunk sha256 (every byte, incl. POSITION)', h(bin) === h(out.bin));
check('node names (in order)', same(json.nodes.map(n => n.name), out.json.nodes.map(n => n.name)), `${json.nodes.length} nodes`);
check('mesh names (in order)', same(json.meshes.map(m => m.name), out.json.meshes.map(m => m.name)), `${json.meshes.length} meshes`);
check('node transforms', same(json.nodes.map(n => [n.matrix, n.translation, n.rotation, n.scale, n.mesh, n.children]), out.json.nodes.map(n => [n.matrix, n.translation, n.rotation, n.scale, n.mesh, n.children])));
check('scenes', same(json.scenes, out.json.scenes));

const prims = (j) => j.meshes.flatMap(m => m.primitives);
const A = prims(json), B = prims(out.json);
check('primitive count', A.length === B.length, `${A.length} vs ${B.length}`);
check('primitive attribute/indices/material/mode', same(A, B));
const vc = (j) => prims(j).map(p => j.accessors[p.attributes.POSITION].count);
check('vertex count per primitive (all 1,610)', same(vc(json), vc(out.json)), `sum ${vc(json).reduce((a, b) => a + b, 0)}`);
const ic = (j) => prims(j).map(p => p.indices == null ? -1 : j.accessors[p.indices].count);
check('index count per primitive', same(ic(json), ic(out.json)));
// index buffer byte comparison
let idxBytesEq = true;
for (const p of A) {
  if (p.indices == null) continue;
  const l1 = accessorLayout(json, p.indices), a = l1.a;
  const w = { 5121: 1, 5123: 2, 5125: 4 }[a.componentType] * a.count;
  const s = l1.start;
  if (Buffer.compare(bin.subarray(s, s + w), out.bin.subarray(s, s + w)) !== 0) { idxBytesEq = false; break; }
}
check('index buffer bytes', idxBytesEq);
check('materials', same(json.materials, out.json.materials), `${(json.materials || []).length}`);
check('extensionsUsed / Required', same([json.extensionsUsed, json.extensionsRequired], [out.json.extensionsUsed, out.json.extensionsRequired]), JSON.stringify(json.extensionsUsed));
check('accessors', same(json.accessors, out.json.accessors));
check('bufferViews', same(json.bufferViews, out.json.bufferViews));
check('POSITION min/max recomputed from data equals stored', minMaxChanged === 0, `${minMaxChanged} accessors differ`);

// ---- 3. shared accessors / bufferViews / overlapping bytes
log('\n== SHARING CHECK (double-deformation risk) ==');
const posUse = new Map(); // accessor -> primitive count
const bvUseByPos = new Map();
let totalPrim = 0;
json.meshes.forEach((m, mi) => m.primitives.forEach((p, pi) => {
  totalPrim++;
  const a = p.attributes.POSITION;
  posUse.set(a, (posUse.get(a) || 0) + 1);
  const bv = json.accessors[a].bufferView;
  bvUseByPos.set(bv, (bvUseByPos.get(bv) || new Set()).add(a));
}));
const sharedAcc = [...posUse].filter(([, c]) => c > 1);
log(`primitives: ${totalPrim}; distinct POSITION accessors: ${posUse.size}`);
log(`POSITION accessors used by >1 primitive: ${sharedAcc.length}`);
const sharedBv = [...bvUseByPos].filter(([, s]) => s.size > 1);
log(`bufferViews holding >1 distinct POSITION accessor: ${sharedBv.length} (distinct POSITION bufferViews: ${bvUseByPos.size})`);
// accessors that are used by POSITION and also by any other attribute / indices
const nonPosUse = new Set();
for (const p of prims(json)) { for (const [k, v] of Object.entries(p.attributes)) if (k !== 'POSITION') nonPosUse.add(v); if (p.indices != null) nonPosUse.add(p.indices); }
const posAlsoOther = [...posAccs].filter(a => nonPosUse.has(a));
log(`POSITION accessors also used as another attribute/indices: ${posAlsoOther.length}`);
const posBvAlsoOther = new Set([...nonPosUse].map(a => json.accessors[a].bufferView));
const bvConflict = [...bvUseByPos.keys()].filter(b => posBvAlsoOther.has(b));
log(`bufferViews containing POSITION that also contain NORMAL/UV/indices data: ${bvConflict.length}`);
// byte-range overlap between POSITION accessors
const ranges = [...posAccs].map(ai => { const l = accessorLayout(json, ai); return [l.start, l.start + (l.a.count - 1) * l.stride + 12, ai]; }).sort((x, y) => x[0] - y[0]);
let overlaps = 0;
for (let i = 1; i < ranges.length; i++) if (ranges[i][0] < ranges[i - 1][1]) overlaps++;
log(`overlapping byte ranges among POSITION accessors: ${overlaps}`);
// meshes referenced by more than one node (instancing) -> a world-space deform would hit shared geometry
const meshUse = new Map();
for (const n of json.nodes) if (n.mesh != null) meshUse.set(n.mesh, (meshUse.get(n.mesh) || 0) + 1);
const sharedMesh = [...meshUse].filter(([, c]) => c > 1);
log(`meshes referenced by >1 node (instancing): ${sharedMesh.length}; nodes with mesh: ${[...meshUse.values()].reduce((a, b) => a + b, 0)}`);
// node hierarchy
const children = json.nodes.filter(n => n.children && n.children.length).length;
const sceneRoots = json.scenes[0].nodes.length;
log(`nodes with children: ${children}; scene root nodes: ${sceneRoots}`);
const verdict = sharedAcc.length + sharedBv.length + posAlsoOther.length + bvConflict.length + overlaps + sharedMesh.length === 0;
log(`VERDICT: ${verdict ? 'no sharing - each primitive owns its POSITION bytes exclusively; no double-deformation risk' : 'SHARING FOUND - see counts above'}`);
log(`\nOVERALL: ${fail === 0 ? 'PASS - all structural checks identical' : fail + ' check(s) differ'}`);
fs.writeFileSync(REPORT, lines.join('\n') + '\n');
