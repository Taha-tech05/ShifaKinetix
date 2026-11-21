// Phase 8: front and side silhouette outlines (all non-arm meshes, bones included) of the male (scaled to female height), v4 and v5; writes SVG + PNG and a numeric table.
// usage: node scripts/silhouette.cjs male.glb v4.glb v5.glb outPrefix        e.g. output/v5-silhouette
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const G = require('./glb.cjs'); const X = require('./geom.cjs');
const root = path.join(__dirname, '..');
const S = 1628.5 / 1756.2;
const [fm, f4, f5, outPrefix] = process.argv.slice(2);
const A = G.readGlb(path.join(root, 'input/model.glb')); const W = G.worldMatrices(A.json);
// arm meshes: centroid |x| > 0.165 and y > 0.5 in the original model (same rule as sections.cjs)
const ARM = new Set(); { const o = X.collect(A.json, A.bin, W, () => true); const c = new Map(); for (let i = 0; i < o.n; i++) { const e = c.get(o.ids[i]) || c.set(o.ids[i], [0, 0, 0]).get(o.ids[i]); e[0] += Math.abs(o.P3[i * 3]); e[1] += o.P3[i * 3 + 1]; e[2]++; } for (const [id, e] of c) if (e[0] / e[2] > 0.165 && e[1] / e[2] > 0.5) ARM.add(id); }
const load = (f, scale) => { const R = G.readGlb(path.resolve(f)); const Sx = X.collect(R.json, R.bin, W, (ni) => !ARM.has(ni)); if (scale !== 1) for (let i = 0; i < Sx.P3.length; i++) Sx.P3[i] *= scale; return Sx; };
const models = [{ name: 'male x0.9273 (same height)', set: load(fm, S), color: [60, 130, 255], css: '#3c82ff' }, { name: 'v4', set: load(f4, 1), color: [120, 120, 120], css: '#888888' }, { name: 'v5', set: load(f5, 1), color: [230, 60, 60], css: '#e63c3c' }];
const BIN = 0.01, NB = 175;
// per model: front (x) and side (z) outlines
function outline(set) {
  const fr = { L: Array.from({ length: NB }, () => [9, -9]), R: Array.from({ length: NB }, () => [9, -9]) }, sd = Array.from({ length: NB }, () => [9, -9]);
  for (let i = 0; i < set.n; i++) {
    const b = Math.floor(set.P3[i * 3 + 1] / BIN); if (b < 0 || b >= NB) continue;
    const x = set.P3[i * 3], z = set.P3[i * 3 + 2], side = x >= 0 ? fr.L : fr.R, ax = Math.abs(x);
    if (ax < side[b][0]) side[b][0] = ax; if (ax > side[b][1]) side[b][1] = ax;
    if (z < sd[b][0]) sd[b][0] = z; if (z > sd[b][1]) sd[b][1] = z;
  }
  return { fr, sd };
}
for (const m of models) m.o = outline(m.set);
// ---------------- raster PNG ----------------
const PW = 1100, PH = 900, img = Buffer.alloc(PW * PH * 3, 255);
const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= PW || y >= PH) return; const o = (y * PW + x) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; };
const line = (x0, y0, x1, y1, c, w = 1) => { const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy), 1); for (let i = 0; i <= n; i++) for (let k = 0; k < w; k++) px(x0 + dx * i / n + k * 0.5, y0 + dy * i / n, c); };
const SC = +(process.env.SC || 480), Y0 = +(process.env.Y0 || 0); // pixels per metre; Y0 = female-frame height at the bottom of the canvas (zoom)
const PY = (y) => 860 - (y - Y0) * SC;
const panels = [{ title: 'FRONT', cx: 300, getX: (m, b, side) => m.o.fr[side][b] }, { title: 'SIDE', cx: 800 }];
function drawFront(m) { for (let b = 1; b < NB; b++) for (const [side, sg] of [['L', 1], ['R', -1]]) { const a = m.o.fr[side][b - 1], c = m.o.fr[side][b]; if (a[1] < 0 || c[1] < 0) continue; const y0 = (b - 0.5) * BIN, y1 = (b + 0.5) * BIN; line(300 + sg * a[1] * SC, PY(y0), 300 + sg * c[1] * SC, PY(y1), m.color, 2); if (a[0] > 0.012 && c[0] > 0.012) line(300 + sg * a[0] * SC, PY(y0), 300 + sg * c[0] * SC, PY(y1), m.color, 1); } }
function drawSide(m) { for (let b = 1; b < NB; b++) { const a = m.o.sd[b - 1], c = m.o.sd[b]; if (a[1] < -5 || c[1] < -5) continue; const y0 = (b - 0.5) * BIN, y1 = (b + 0.5) * BIN; line(800 + a[0] * SC, PY(y0), 800 + c[0] * SC, PY(y1), m.color, 2); line(800 + a[1] * SC, PY(y0), 800 + c[1] * SC, PY(y1), m.color, 2); } }
for (const m of models) { drawFront(m); drawSide(m); }
// thin lines of the three models; v5 last (red) is thicker so the others stay visible beside it
// height guides (original heights x s): waist 1.04, hip 0.89, thigh 0.76, neck 1.50
for (const [lab, y] of [['neck', 1.50], ['waist', 1.04], ['hip', 0.89], ['thigh', 0.76]]) for (let x = 40; x < PW - 40; x += 8) px(x, PY(y * S), [200, 200, 200]);
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const t = Buffer.from(type), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); }
const raw = Buffer.alloc((PW * 3 + 1) * PH); for (let y = 0; y < PH; y++) { raw[y * (PW * 3 + 1)] = 0; img.copy(raw, y * (PW * 3 + 1) + 1, y * PW * 3, (y + 1) * PW * 3); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(PW, 0); ihdr.writeUInt32BE(PH, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(path.resolve(outPrefix + '.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
// ---------------- SVG ----------------
const pts = (m, kind) => { const out = []; if (kind === 'front') { for (const [side, sg] of [['L', 1], ['R', -1]]) { const p = []; for (let b = 1; b < NB; b++) { const a = m.o.fr[side][b]; if (a[1] > 0) p.push(`${(300 + sg * a[1] * SC).toFixed(1)},${PY((b + 0.5) * BIN).toFixed(1)}`); } out.push(p.join(' ')); } } else { for (const k of [0, 1]) { const p = []; for (let b = 1; b < NB; b++) { const a = m.o.sd[b]; if (a[1] > -5) p.push(`${(800 + a[k] * SC).toFixed(1)},${PY((b + 0.5) * BIN).toFixed(1)}`); } out.push(p.join(' ')); } } return out; };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" width="${PW}" height="${PH}" font-family="sans-serif"><rect width="100%" height="100%" fill="#fff"/><text x="300" y="40" text-anchor="middle" font-size="22">FRONT</text><text x="800" y="40" text-anchor="middle" font-size="22">SIDE</text><text x="30" y="${PH - 20}" font-size="14">outer outline of all non-arm meshes (bones included); blue = male scaled x0.9273, grey = v4, red = v5; dotted lines: neck 1.50, waist 1.04, hip 0.89, thigh 0.76 (x s)</text>`;
for (const [lab, y] of [['neck', 1.50], ['waist', 1.04], ['hip', 0.89], ['thigh', 0.76]]) svg += `<line x1="40" x2="${PW - 40}" y1="${PY(y * S)}" y2="${PY(y * S)}" stroke="#ccc" stroke-dasharray="4 4"/><text x="${PW - 40}" y="${PY(y * S) - 4}" font-size="12" text-anchor="end" fill="#888">${lab}</text>`;
for (const m of models) for (const kind of ['front', 'side']) for (const p of pts(m, kind)) svg += `<polyline points="${p}" fill="none" stroke="${m.css}" stroke-width="${m.name === 'v5' ? 2.2 : 1.6}"/>`;
svg += models.map((m, i) => `<rect x="${40}" y="${60 + i * 22}" width="14" height="4" fill="${m.css}"/><text x="62" y="${66 + i * 22}" font-size="14">${m.name}</text>`).join('') + '</svg>';
fs.writeFileSync(path.resolve(outPrefix + '.svg'), svg);
// ---------------- numeric table: half-width per level (mm, per side, outer) and depth ----------------
const lines = ['level (orig y)  female y   front half-width mm (male x s | v4 | v5)   side depth mm (male x s | v4 | v5)'];
for (const [lab, y] of [['neck', 1.50], ['chest', 1.28], ['waist', 1.04], ['hip', 0.89], ['upper thigh', 0.76], ['knee-1', 0.55]]) {
  const b = Math.round(y * S / BIN), hw = models.map(m => ((m.o.fr.L[b][1] + m.o.fr.R[b][1]) / 2 * 1000).toFixed(0)), dp = models.map(m => ((m.o.sd[b][1] - m.o.sd[b][0]) * 1000).toFixed(0));
  lines.push(`${(lab + ' ' + y).padEnd(18)}${(y * S).toFixed(3).padEnd(10)}${hw.join(' | ').padEnd(40)}${dp.join(' | ')}`);
}
fs.writeFileSync(path.resolve(outPrefix + '.txt'), lines.join('\n') + '\n'); console.log(lines.join('\n'));
