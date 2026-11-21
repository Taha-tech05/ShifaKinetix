// Shared geometry helpers: spatial grid, nearest-vertex search, exact Euclidean distance transform, world-space collection.
const G = require('./glb.cjs');

const BONE_MATS = new Set(['Bone', 'Cartilage', 'Cartilage.001', 'Cartilage.002', 'Suture']); // the set the app's pack builder calls bone
const smooth = (e0, e1, x) => { let t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

// ---- uniform grid over a point set; optional ids per point (to skip a given id in the search)
function makeGrid(P3, N, ids, cell = 0.005) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const v = P3[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const dim = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 1);
  const head = new Int32Array(dim[0] * dim[1] * dim[2]).fill(-1), next = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const cx = Math.floor((P3[i * 3] - lo[0]) / cell), cy = Math.floor((P3[i * 3 + 1] - lo[1]) / cell), cz = Math.floor((P3[i * 3 + 2] - lo[2]) / cell);
    const id = (cz * dim[1] + cy) * dim[0] + cx; next[i] = head[id]; head[id] = i;
  }
  return { P3, ids, head, next, lo, dim, cell };
}
// nearest point in the grid (optionally ignoring points whose id === skipId); returns {d, i} (i = -1 if none within maxR cells)
function nearest(g, x, y, z, maxR = 16, skipId = -1) {
  const { dim, head, next, P3, cell, lo, ids } = g;
  const cx = Math.floor((x - lo[0]) / cell), cy = Math.floor((y - lo[1]) / cell), cz = Math.floor((z - lo[2]) / cell);
  let best = Infinity, bi = -1;
  for (let r = 0; r <= maxR; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue;
      const X = cx + dx, Y = cy + dy, Z = cz + dz;
      if (X < 0 || Y < 0 || Z < 0 || X >= dim[0] || Y >= dim[1] || Z >= dim[2]) continue;
      for (let i = head[(Z * dim[1] + Y) * dim[0] + X]; i !== -1; i = next[i]) {
        if (skipId >= 0 && ids[i] === skipId) continue;
        const d = (P3[i * 3] - x) ** 2 + (P3[i * 3 + 1] - y) ** 2 + (P3[i * 3 + 2] - z) ** 2;
        if (d < best) { best = d; bi = i; }
      }
    }
    if (bi >= 0 && Math.sqrt(best) <= r * cell) break;
  }
  return { d: Math.sqrt(best), i: bi };
}

// ---- exact squared Euclidean distance transform (Felzenszwalb & Huttenlocher), separable
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const dq = q - v[k]; d[q] = dq * dq + f[v[k]]; }
}
// grid of boolean "occupied" cells -> Float32 distance (metres) to the nearest occupied cell centre
function distanceField(occ, dim, cell) {
  const [nx, ny, nz] = dim, INF = 1e12;
  const f = new Float64Array(nx * ny * nz);
  for (let i = 0; i < f.length; i++) f[i] = occ[i] ? 0 : INF;
  const m = Math.max(nx, ny, nz), line = new Float64Array(m), out = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { // along x
    const o = (k * ny + j) * nx; for (let i = 0; i < nx; i++) line[i] = f[o + i]; edt1d(line, nx, out, v, z); for (let i = 0; i < nx; i++) f[o + i] = out[i];
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { // along y
    for (let j = 0; j < ny; j++) line[j] = f[(k * ny + j) * nx + i]; edt1d(line, ny, out, v, z); for (let j = 0; j < ny; j++) f[(k * ny + j) * nx + i] = out[j];
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { // along z
    for (let k = 0; k < nz; k++) line[k] = f[(k * ny + j) * nx + i]; edt1d(line, nz, out, v, z); for (let k = 0; k < nz; k++) f[(k * ny + j) * nx + i] = out[k];
  }
  const res = new Float32Array(f.length);
  for (let i = 0; i < f.length; i++) res[i] = Math.sqrt(Math.min(f[i], INF)) * cell;
  return res;
}
// trilinear lookup; outside the grid returns 1e3 (far)
function sampleField(fld, lo, dim, cell, x, y, z) {
  const fx = (x - lo[0]) / cell, fy = (y - lo[1]) / cell, fz = (z - lo[2]) / cell;
  if (fx < 0 || fy < 0 || fz < 0 || fx >= dim[0] - 1 || fy >= dim[1] - 1 || fz >= dim[2] - 1) return 1e3;
  const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), tx = fx - i, ty = fy - j, tz = fz - k;
  const nx = dim[0], nxy = dim[0] * dim[1], b = k * nxy + j * nx + i;
  const c00 = fld[b] * (1 - tx) + fld[b + 1] * tx, c10 = fld[b + nx] * (1 - tx) + fld[b + nx + 1] * tx;
  const c01 = fld[b + nxy] * (1 - tx) + fld[b + nxy + 1] * tx, c11 = fld[b + nxy + nx] * (1 - tx) + fld[b + nxy + nx + 1] * tx;
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
}

// ---- collect world-space vertices (+ unit world normals) of primitives chosen by pred(ni, meshName, matName, prim)
function collect(json, bin, W, pred) {
  const mats = json.materials.map(m => m.name), items = [];
  let n = 0;
  json.nodes.forEach((node, ni) => {
    if (node.mesh == null) return;
    const mesh = json.meshes[node.mesh];
    mesh.primitives.forEach((p, pi) => { if (pred(ni, mesh.name, mats[p.material], p)) { items.push([ni, pi]); n += json.accessors[p.attributes.POSITION].count; } });
  });
  const P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), ids = new Int32Array(n), prim = new Int32Array(n), vidx = new Int32Array(n), isBelly = new Uint8Array(n);
  let k = 0;
  const cache = new Map();
  for (const [ni, pi] of items) {
    const M = W[ni]; let Mi = cache.get(ni); if (!Mi) { Mi = G.invertMat(M); cache.set(ni, Mi); }
    const mesh = json.meshes[json.nodes[ni].mesh], p = mesh.primitives[pi];
    const pos = G.readVec3(json, bin, p.attributes.POSITION), nrm = G.readVec3(json, bin, p.attributes.NORMAL);
    const belly = mats[p.material] === 'Muscles.001' ? 1 : 0;
    for (let i = 0; i < pos.length / 3; i++, k++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      P3[k * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; P3[k * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; P3[k * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      const a = nrm[i * 3], b = nrm[i * 3 + 1], c = nrm[i * 3 + 2];
      const w0 = Mi[0] * a + Mi[1] * b + Mi[2] * c, w1 = Mi[4] * a + Mi[5] * b + Mi[6] * c, w2 = Mi[8] * a + Mi[9] * b + Mi[10] * c, l = Math.hypot(w0, w1, w2) || 1;
      N3[k * 3] = w0 / l; N3[k * 3 + 1] = w1 / l; N3[k * 3 + 2] = w2 / l;
      ids[k] = ni; prim[k] = pi; vidx[k] = i; isBelly[k] = belly;
    }
  }
  return { P3, N3, ids, prim, vidx, isBelly, n };
}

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

module.exports = { BONE_MATS, smooth, makeGrid, nearest, distanceField, sampleField, collect, principalAxis };
