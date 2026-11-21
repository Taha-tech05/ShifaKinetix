// Phase 8 step 1: ANSUR II columns for waist / hip / thigh / neck / chest / shoulder slope, female/male ratios,
// waist-to-hip ratios (ratio of means and mean of per-subject ratios) and a shoulder-slope proxy. Read-only on data/*.csv; writes data/ansur-v5.json (new file).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'data');
function load(f) { const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).filter(Boolean); return { head: lines[0].replace(/^﻿/, '').split(','), rows: lines.slice(1).map(l => l.split(',')) }; }
const D = { male: load('ANSUR_II_MALE_Public.csv'), female: load('ANSUR_II_FEMALE_Public.csv') };
const col = (d, c) => { const i = d.head.indexOf(c); if (i < 0) throw new Error('missing column ' + c); return d.rows.map(r => +r[i]); };
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v) => { const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)); };
const S = mean(col(D.female, 'stature')) / mean(col(D.male, 'stature'));
const cols = ['stature', 'waistcircumference', 'waistbreadth', 'waistdepth', 'buttockcircumference', 'buttockdepth', 'hipbreadth', 'bicristalbreadth', 'thighcircumference', 'lowerthighcircumference', 'neckcircumference', 'neckcircumferencebase', 'chestcircumference', 'chestbreadth', 'chestdepth', 'shouldercircumference', 'biacromialbreadth', 'bideltoidbreadth', 'shoulderlength', 'cervicaleheight', 'acromialheight', 'suprasternaleheight', 'waistheightomphalion', 'iliocristaleheight', 'trochanterionheight', 'buttockheight', 'crotchheight', 'kneeheightmidpatella', 'abdominalextensiondepthsitting'];
const out = { stature_ratio_s: S, columns: {}, derived: {} };
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('column', 32) + pad('male mean (sd)', 20) + pad('female mean (sd)', 20) + pad('F/M', 8) + pad('F/M / s', 9));
for (const c of cols) {
  const m = col(D.male, c), f = col(D.female, c);
  out.columns[c] = { maleMean: mean(m), maleSD: sd(m), femaleMean: mean(f), femaleSD: sd(f), nMale: m.length, nFemale: f.length, ratio: mean(f) / mean(m), residualAfterStature: mean(f) / mean(m) / S };
  console.log(pad(c, 32) + pad(mean(m).toFixed(1) + ' (' + sd(m).toFixed(1) + ')', 20) + pad(mean(f).toFixed(1) + ' (' + sd(f).toFixed(1) + ')', 20) + pad((mean(f) / mean(m)).toFixed(4), 8) + (mean(f) / mean(m) / S).toFixed(4));
}
const ratioOf = (a, b, d) => { const x = col(d, a), y = col(d, b); return x.map((v, i) => v / y[i]); };
const whr = (a, b) => { const rm = mean(col(D.male, a)) / mean(col(D.male, b)), rf = mean(col(D.female, a)) / mean(col(D.female, b)), pm = mean(ratioOf(a, b, D.male)), pf = mean(ratioOf(a, b, D.female)); return { maleOfMeans: rm, femaleOfMeans: rf, ratioOfMeans: rf / rm, malePerSubject: pm, femalePerSubject: pf, ratioPerSubject: pf / pm }; };
out.derived.waistToHip_circumference = whr('waistcircumference', 'buttockcircumference');
out.derived.waistToHip_breadth = whr('waistbreadth', 'hipbreadth');
out.derived.waistToChest_circumference = whr('waistcircumference', 'chestcircumference');
out.derived.waistToChest_breadth = whr('waistbreadth', 'chestbreadth');
out.derived.waistToHip_depth = whr('waistdepth', 'buttockdepth');
out.derived.thighToWaist_circumference = whr('thighcircumference', 'waistcircumference');
out.derived.neckToStature = whr('neckcircumference', 'stature');
// shoulder slope proxy: vertical drop from the neck-base landmark (cervicale) to the acromion, over the half biacromial breadth
const slope = (d) => { const cv = col(d, 'cervicaleheight'), ac = col(d, 'acromialheight'), bb = col(d, 'biacromialbreadth'); const drop = cv.map((v, i) => v - ac[i]); const ang = drop.map((v, i) => Math.atan2(v, bb[i] / 2) * 180 / Math.PI); return { dropMean: mean(drop), dropSD: sd(drop), angleMeanDeg: mean(ang), angleSDDeg: sd(ang) }; };
const sm = slope(D.male), sf = slope(D.female);
out.derived.shoulderSlopeProxy = { male: sm, female: sf, dropRatio: sf.dropMean / sm.dropMean, dropRatioAfterStature: sf.dropMean / sm.dropMean / S, angleDifferenceDeg: sf.angleMeanDeg - sm.angleMeanDeg, pooledSDDeg: Math.sqrt((sm.angleSDDeg ** 2 + sf.angleSDDeg ** 2) / 2), cohenD: (sf.angleMeanDeg - sm.angleMeanDeg) / Math.sqrt((sm.angleSDDeg ** 2 + sf.angleSDDeg ** 2) / 2) };
console.log('\nstature ratio s =', S.toFixed(4));
for (const [k, v] of Object.entries(out.derived)) {
  if (k === 'shoulderSlopeProxy') continue;
  console.log(pad(k, 30), `male ${v.maleOfMeans.toFixed(4)} female ${v.femaleOfMeans.toFixed(4)} ratio of means ${v.ratioOfMeans.toFixed(4)} | per-subject male ${v.malePerSubject.toFixed(4)} female ${v.femalePerSubject.toFixed(4)} ratio ${v.ratioPerSubject.toFixed(4)}`);
}
const sp = out.derived.shoulderSlopeProxy;
console.log(`shoulder slope proxy (cervicale-acromion drop / half biacromial): male drop ${sp.male.dropMean.toFixed(1)} mm, angle ${sp.male.angleMeanDeg.toFixed(2)} deg (sd ${sp.male.angleSDDeg.toFixed(2)}); female drop ${sp.female.dropMean.toFixed(1)} mm, angle ${sp.female.angleMeanDeg.toFixed(2)} deg (sd ${sp.female.angleSDDeg.toFixed(2)}); difference ${sp.angleDifferenceDeg.toFixed(2)} deg, Cohen d ${sp.cohenD.toFixed(2)}; drop ratio ${sp.dropRatio.toFixed(4)} (after stature ${sp.dropRatioAfterStature.toFixed(4)})`);
fs.writeFileSync(path.join(dir, 'ansur-v5.json'), JSON.stringify(out, null, 1));
