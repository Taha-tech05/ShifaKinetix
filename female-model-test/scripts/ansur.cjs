// Means and female/male ratios from the two ANSUR II public CSVs in data/.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'data');
function load(f) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).filter(Boolean);
  const head = lines[0].replace(/^﻿/, '').split(',');
  return { head, rows: lines.slice(1).map(l => l.split(',')) };
}
const M = load('ANSUR_II_MALE_Public.csv'), F = load('ANSUR_II_FEMALE_Public.csv');
const stat = (d, col) => { const i = d.head.indexOf(col); if (i < 0) return null; const v = d.rows.map(r => +r[i]).filter(Number.isFinite); const n = v.length, m = v.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); return { n, mean: m, sd }; };
console.log('male cols', M.head.length, 'female cols', F.head.length, 'rows', M.rows.length, F.rows.length);
console.log('columns containing breadth/trochan/crist/ilia/pelv/hip:', M.head.filter(h => /breadth|troch|crist|ilia|pelv|hip|stature|shoulder|thigh|bicep|calf|forearm|wrist/.test(h)).join(' '));
const cols = process.argv.slice(2);
const out = {};
for (const c of cols) {
  const m = stat(M, c), f = stat(F, c);
  if (!m || !f) { console.log(c.padEnd(26), 'NOT IN DATASET'); continue; }
  out[c] = { maleMean: +m.mean.toFixed(2), femaleMean: +f.mean.toFixed(2), maleSD: +m.sd.toFixed(2), femaleSD: +f.sd.toFixed(2), nMale: m.n, nFemale: f.n, ratio: +(f.mean / m.mean).toFixed(4) };
  console.log(c.padEnd(26), `male ${m.mean.toFixed(1)} (sd ${m.sd.toFixed(1)}, n=${m.n})  female ${f.mean.toFixed(1)} (sd ${f.sd.toFixed(1)}, n=${f.n})  ratio F/M ${(f.mean / m.mean).toFixed(4)}`);
}
fs.writeFileSync(path.join(__dirname, '..', 'data', 'ansur-means.json'), JSON.stringify(out, null, 2));
