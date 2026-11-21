// Phase 7: compare inside-bone fractions of chosen muscles across muscle-bone-metrics CSVs. usage: node scripts/cmp-pen.cjs a.csv b.csv ...
const fs = require('fs'), path = require('path');
const files = process.argv.slice(2);
const rows = files.map(f => { const m = new Map(); fs.readFileSync(f, 'utf8').trim().split('\n').slice(1).forEach(l => { const c = l.split(','); m.set(c[0], c); }); return m; });
const want = [/^Serratus_anterior/, /^Subscapular/, /^External_intercostal/, /^Internal_intercost/, /^Innermost_intercostal/, /^Serratus_posterior/, /^Gluteus_(medius|minimus|maximus)/, /^Teres_major/, /^Medial_head_of_biceps/, /^Pectoralis_minor/, /^Rhomboid/, /^Levator_scapulae/, /^Supraspinatus/, /^Infraspinatus/];
const names = [...rows[0].keys()].filter(n => want.some(r => r.test(n))).sort();
console.log('inside-bone fraction (%)  columns: before | ' + files.map(f => path.basename(f).replace('muscle-bone-metrics-', '').replace('.csv', '')).join(' | '));
for (const n of names) console.log(n.replace(/_Generated.*|_Cube.*|_Plane.*/, '').padEnd(46) + (100 * +rows[0].get(n)[7]).toFixed(1).padStart(6) + ' |' + rows.map(r => r.get(n) ? (100 * +r.get(n)[8]).toFixed(1).padStart(6) : '   n/a').join(' |'));
const tot = (r, col) => { let p = 0, c = 0; for (const v of r.values()) { p += +v[col]; c++; } return p / c; };
console.log('mean over all muscles'.padEnd(46) + (100 * tot(rows[0], 7)).toFixed(2).padStart(6) + ' |' + rows.map(r => (100 * tot(r, 8)).toFixed(2).padStart(6)).join(' |'));
