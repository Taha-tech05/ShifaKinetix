// Phase 8 objective test: soft-tissue cross-section ratios (female / male mesh) at the fixed heights vs the ANSUR II targets, plus waist-to-hip ratios.
// usage: node scripts/v5-targets.cjs a.glb [b.glb ...]  [> text]      (OUTFILE=output/x.txt to also save)
const path = require('path'); const G = require('./glb.cjs');
const { S, collectSoft, section } = require('./sections.cjs');
const root = path.join(__dirname, '..');
const PR = JSON.parse(require('fs').readFileSync(path.join(root, 'params.json'), 'utf8')).v5;
const T = PR.ansurTargetsV5, LV = PR.measurementLevels_m;
const A = G.readGlb(path.join(root, 'input/model.glb'));
const male = collectSoft(A);
const reg = { trunk: (s) => [-0.2 * s, 0.2 * s], leftthigh: (s) => [0.01 * s, 0.2 * s], neck: (s) => [-0.07 * s, 0.07 * s] };
const sec = (Sset, s, name) => { const d = LV[name]; return section(Sset, d.y * s, reg[d.region](s)[0], reg[d.region](s)[1], 0.006); };
const m = {}; for (const n of ['waist', 'hip', 'chest', 'upperThigh', 'lowerThigh', 'neck']) m[n] = sec(male, 1, n);
const out = [], log = (s = '') => { console.log(s); out.push(s); };
const tr = T.femaleMaleRatio;
// level, dimension, ANSUR column used as the target
const rows = [['waist', 'breadth', 'waistbreadth'], ['waist', 'depth', 'waistdepth'], ['waist', 'perimeter', 'waistcircumference'], ['hip', 'breadth', 'hipbreadth'], ['hip', 'depth', 'buttockdepth'], ['hip', 'perimeter', 'buttockcircumference'], ['upperThigh', 'perimeter', 'thighcircumference'], ['lowerThigh', 'perimeter', 'lowerthighcircumference'], ['neck', 'perimeter', 'neckcircumference'], ['chest', 'breadth', 'chestbreadth'], ['chest', 'depth', 'chestdepth']];
const files = process.argv.slice(2);
const res = files.map(f => { const R = G.readGlb(path.resolve(f)); const Sset = collectSoft(R); const r = {}; for (const n of ['waist', 'hip', 'chest', 'upperThigh', 'lowerThigh', 'neck']) r[n] = sec(Sset, S, n); return { f, r }; });
log('== SOFT-TISSUE CROSS-SECTION RATIOS female mesh / male mesh at fixed heights (original-frame y x s for the female), vs ANSUR II female/male ratios ==');
log('level / dimension'.padEnd(30) + 'ANSUR column'.padEnd(26) + 'target'.padStart(8) + res.map(x => path.basename(x.f).replace('model-female-', '').replace('.glb', '').padStart(9)).join('') + '   (columns: achieved ratio; +/- % from target in brackets for the last file)');
for (const [lv, dim, col] of rows) {
  const tgt = tr[col]; const vals = res.map(x => x.r[lv][dim] / m[lv][dim]);
  const last = vals[vals.length - 1];
  log(`${lv} ${dim} (y ${LV[lv].y})`.padEnd(30) + col.padEnd(26) + tgt.toFixed(4).padStart(8) + vals.map(v => v.toFixed(4).padStart(9)).join('') + `   (${((last / tgt - 1) * 100 >= 0 ? '+' : '') + ((last / tgt - 1) * 100).toFixed(1)}%)`);
}
log('\n== WAIST-TO-HIP RATIO measured on the mesh cross-sections ==');
const wh = (r, dim) => r.waist[dim] / r.hip[dim];
for (const dim of ['breadth', 'perimeter']) {
  const tgt = dim === 'breadth' ? T.waistToHip.breadth.ratioOfMeans : T.waistToHip.circumference.ratioOfMeans;
  const mWHR = m.waist[dim] / m.hip[dim];
  log(`${dim === 'breadth' ? 'breadth (x extent)' : 'hull perimeter'}: male mesh WHR ${mWHR.toFixed(4)}; ANSUR female/male WHR ratio target ${tgt.toFixed(4)} -> target female mesh WHR ${(mWHR * tgt).toFixed(4)}`);
  for (const x of res) log(`   ${path.basename(x.f).padEnd(24)} WHR ${wh(x.r, dim).toFixed(4)}   female/male WHR ratio ${(wh(x.r, dim) / mWHR).toFixed(4)}   (target ${tgt.toFixed(4)}, off by ${(((wh(x.r, dim) / mWHR) / tgt - 1) * 100).toFixed(1)}%)`);
}
log(`\nreference: ANSUR WHR (circumference) male ${T.waistToHip.circumference.male}, female ${T.waistToHip.circumference.female}; (breadth) male ${T.waistToHip.breadth.male}, female ${T.waistToHip.breadth.female}`);
if (process.env.OUTFILE) require('fs').writeFileSync(path.resolve(process.env.OUTFILE), out.join('\n') + '\n');
