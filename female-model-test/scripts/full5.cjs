// v5 full-body deformation (params.json "v5"): v4 + a soft-tissue contour field (waist, hip/buttock, upper thigh, neck) from ANSUR II,
// with a bone-proximity anchor and a hard non-penetration pass against the (unchanged) v4 bones.
// Usage (run from female-model-test/):  node scripts/full5.cjs                       -> output/model-female-v5.glb
//   scratch / ablation builds never touch output/: V5_OUT=scratch/x.glb V5_SET='{"contour":false}' node scripts/full5.cjs
const fs = require('fs');
const path = require('path');
const G = require('./glb.cjs');
const X = require('./geom.cjs');
const { BONE_MATS, smooth } = X;
const root = path.join(__dirname, '..');
const P = JSON.parse(fs.readFileSync(path.join(root, 'params.json'), 'utf8')).v5;
const SRC = path.join(root, 'input', 'model.glb');
const SCR = process.env.V5_OUT ? path.resolve(process.env.V5_OUT) : null;
const OUT = SCR || path.join(root, 'output', 'model-female-v5.glb');
const REPDIR = SCR ? path.dirname(SCR) : path.join(root, 'output');
const TAG = SCR ? path.basename(SCR, '.glb') + '-' : 'v5-';
const OV = process.env.V5_SET ? JSON.parse(process.env.V5_SET) : {};
const val = (k, d) => (k in OV ? OV[k] : d);
const lines = [];
const log = (s = '') => { console.log(s); lines.push(s); };
const ratio = (k) => P.anthropometry[k].female / P.anthropometry[k].male;

// ---------------- derived parameters ----------------
const S = ratio('stature_mm');
const Rbia = ratio('biacromial_breadth_mm') / S, Rdel = ratio('bideltoid_breadth_mm') / S;
const Rhip = ratio('hip_breadth_mm') / S, Rcri = ratio('bicristal_breadth_mm') / S;
const ALPHA = val('shoulderGirdleMedialFraction', P.shoulderGirdleMedialFraction.value);
const AsBone = (Rbia - 1) * ALPHA, AsSoft = (Rdel - 1) * ALPHA, AhSoft = (Rhip - 1) * val('softHipLobeScale', 1), AbBone = Rcri - 1;
const NTH = val('upperThoraxNarrowingFactor', P.upperThoraxNarrowingFactor.value);
const SHORT = val('sternumShorteningFactor', P.sternumShorteningFactor.value);
const FT = val('femurLateralTranslation_m', P.femurLateralTranslation_m.value);
const FQ = val('femurQAngle_deg', P.femurQAngle_deg.value) * Math.PI / 180;
const DOM = val('contactDominance', P.contactDominance.enabled);
const FEX = val('fasciaExtraShrink', P.fasciaExtraShrink.value);
const FASC = val('fasciaFollow', true);
const ACET = val('acetabulumFollowsFemoralHead', P.acetabulumFollowsFemoralHead.value);
const cMuscle = (r) => Math.sqrt(r / S) / S;
const cUpper = cMuscle(P.muscle.femaleToMaleMuscleMassRatio.upperBody), cLower = cMuscle(P.muscle.femaleToMaleMuscleMassRatio.lowerBody);
const L = P.landmarksWorldY, MID = P.midlineX;
const [SH0, SH1] = [P.shoulderSoftLateralAbsX.zero, P.shoulderSoftLateralAbsX.full];
const D0 = P.boneBlend.D0_m, D1 = P.boneBlend.D1_m, VOX = P.boneBlend.voxel_m;
const CZ = P.contactAnchoring.zero_m, CF = P.contactAnchoring.full_m;
const DL0 = val('dominanceDelta0_m', P.contactDominance.delta0_m), DL1 = val('dominanceDelta1_m', P.contactDominance.delta1_m);
const DOMG = P.contactDominance.groups.map(n => ['armL', 'armR', 'girdleL', 'girdleR', 'pelvis', 'axial', 'femurL', 'femurR'].indexOf(n)); // bone groups that get contact priority
const TH = P.upperThoraxNarrowingFactor.profile, TSL = P.upperThoraxNarrowingFactor.softLateralAbsX;
const SP = P.sternumShorteningFactor, SPP = SP.profile;
const AC = P.acetabulumFollowsFemoralHead;
const CT = P.contour, CON = val('contour', true), NPEN = val('nonPenetration', CT.nonPenetration.enabled);
const NDS = val('neckDepthShare', CT.neck.depthShare), GTR = val('gainTrunk', CT.trunk.gain), GTH = val('gainThigh', CT.thigh.gain), GNK = val('gainNeck', CT.neck.gain);
const [AN0, AN1] = [val('anchorDb0_m', CT.anchor.Db0_m), val('anchorDb1_m', CT.anchor.Db1_m)], [NA0, NA1] = [val('neckAnchorDb0_m', CT.neck.anchor.Db0_m), val('neckAnchorDb1_m', CT.neck.anchor.Db1_m)];
const TRUNKNS = CT.trunkMusclesNoLongAxisShrink.regex.map(r => new RegExp(r)), TNS_ON = val('trunkNoShrink', true);
const knot = (K, y) => { if (y <= K[0][0]) return K[0][1]; for (let i = 0; i < K.length - 1; i++) if (y <= K[i + 1][0]) return K[i][1] + (K[i + 1][1] - K[i][1]) * smooth(K[i][0], K[i + 1][0], y); return K[K.length - 1][1]; };
let GON = true; // contour field on/off (switched off for the v4 reference position used by the non-penetration pass)
const [AX0, AX1, AY0, AY1] = [val('acetAbsXFrom_m', AC.absXFrom_m), val('acetAbsXTo_m', AC.absXTo_m), val('acetYFrom_m', AC.yFrom_m), val('acetYTo_m', AC.yTo_m)];
const FR = P.femurQAngle_deg.rampAboveKnee_m, FTR = P.femurLateralTranslation_m.rampAboveKnee_m;
log('== v5 DERIVED PARAMETERS (ANSUR II means computed from data/*.csv; see params.json v2/v4 for citations) ==');
if (Object.keys(OV).length) log('OVERRIDES (scratch/ablation build): ' + JSON.stringify(OV));
log(`uniform stature scale s = ${S.toFixed(4)}; shoulder girdle medial fraction ${ALPHA}; hip soft lobe residual ${(Rhip - 1).toFixed(4)}; bicristal residual ${(Rcri - 1).toFixed(4)}`);
log(`v5: contour ${CON} (gains trunk ${GTR}, thigh ${GTH}, neck ${GNK}; anchor ${AN0}/${AN1} m), nonPenetration ${NPEN}, trunkNoShrink ${TNS_ON}`);
log(`v4: upperThoraxNarrowingFactor ${NTH}, sternumShorteningFactor ${SHORT}, femurLateralTranslation_m ${FT}, femurQAngle_deg ${(FQ * 180 / Math.PI).toFixed(3)}, contactDominance ${DOM}, fasciaExtraShrink ${FEX}, fasciaFollow ${FASC}, acetabulumFollows ${ACET}`);

const ph = (y) => smooth(L.knee, L.hip, y) * (1 - smooth(L.iliacCrest, L.waist, y));
const ps = (y) => smooth(L.waist, L.shoulder, y) * (1 - smooth(L.shoulder, L.neck, y));
const pbp = (y) => smooth(L.hip, L.iliacCrest, y) * (1 - smooth(L.iliacCrest, L.aboveCrest, y));
const pt = (y) => smooth(TH.yFrom_m, TH.yTo_m, y) * (1 - smooth(TH.yFadeFrom_m, TH.yFadeTo_m, y)); // upper-thorax profile
// sternum shortening: points below yTop move UP by SHORT*(yTop-y), anterior and near the midline only (original frame, metres)
const stDelta = (x, y, z) => SHORT * smooth(SPP.yFrom_m, SPP.yTo_m, y) * (1 - smooth(SP.yTop_m, SP.yTop_m + SPP.fadeAboveTopBy_m, y)) * (1 - smooth(SPP.absXFrom_m, SPP.absXTo_m, Math.abs(x - MID))) * smooth(SPP.zFrom_m, SPP.zTo_m, z) * (SP.yTop_m - y);

// ---------------- load + classify ----------------
const { json, bin } = G.readGlb(SRC);
const W = G.worldMatrices(json);
const newJson = JSON.parse(JSON.stringify(json));
const newBin = Buffer.from(bin);
const mats = json.materials.map(m => m.name);
const rx = (k) => P.boneGroups[k].map(s => new RegExp(s));
const GR = { arm: rx('arm'), girdle: rx('girdle'), pelvis: rx('pelvis'), femur: rx('femur') };
const FASCIA = P.fasciaExtraShrink.nodes.map(s => new RegExp(s));
const isBoneMat = (m) => BONE_MATS.has(m) || m === 'Teeth';
const GN = ['armL', 'armR', 'girdleL', 'girdleR', 'pelvis', 'axial', 'femurL', 'femurR'];
const NG = GN.length;
function groupOf(name) {
  const side = /\.l(\.|_)/.test(name) ? 0 : /\.r(\.|_)/.test(name) ? 1 : -1;
  if (GR.arm.some(r => r.test(name))) return side; // 0 / 1
  if (GR.girdle.some(r => r.test(name))) return 2 + (side < 0 ? 0 : side);
  if (GR.pelvis.some(r => r.test(name))) return 4;
  if (GR.femur.some(r => r.test(name))) return 6 + (side < 0 ? 0 : side);
  return 5;
}

// ---------------- distance fields per bone group (original geometry) ----------------
log('\nbuilding bone-group distance fields ...');
const bonePred = (ni, name, mat) => isBoneMat(mat);
const boneW = X.collect(json, bin, W, bonePred);
const grpOfNode = new Int8Array(json.nodes.length).fill(5);
json.nodes.forEach((n, ni) => { if (n.mesh != null) grpOfNode[ni] = groupOf(json.meshes[n.mesh].name); });
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < boneW.n; i++) for (let k = 0; k < 3; k++) { const v = boneW.P3[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
const margin = D1 + 0.01; for (let k = 0; k < 3; k++) { lo[k] -= margin; hi[k] += margin; }
// mirror-symmetric grid: x = 0 is the centre node and bone vertices go to the NEAREST node, so the left and right bones produce mirrored distance fields (v3 floored to the lower corner on an off-centre grid: 0.9 mm of introduced asymmetry, more once contact dominance sharpens the blend)
const SYM = val('symmetricGrid', P.boneBlend.symmetricGrid !== false);
if (SYM) { const mHalf = Math.ceil(Math.max(Math.abs(lo[0]), Math.abs(hi[0])) / VOX); lo[0] = -mHalf * VOX; hi[0] = mHalf * VOX; }
const gi = (v, l) => (SYM ? Math.round((v - l) / VOX) : Math.floor((v - l) / VOX));
const dim = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / VOX) + 1);
const occ = GN.map(() => new Uint8Array(dim[0] * dim[1] * dim[2]));
const gCount = new Array(NG).fill(0);
for (let i = 0; i < boneW.n; i++) {
  const g = grpOfNode[boneW.ids[i]]; gCount[g]++;
  const cx = gi(boneW.P3[i * 3], lo[0]), cy = gi(boneW.P3[i * 3 + 1], lo[1]), cz = gi(boneW.P3[i * 3 + 2], lo[2]);
  occ[g][(cz * dim[1] + cy) * dim[0] + cx] = 1;
}
const dist = occ.map(o => X.distanceField(o, dim, VOX));
log(`voxel grid ${dim.join('x')} (${(dim[0] * dim[1] * dim[2] / 1e6).toFixed(1)} M cells); bone vertices per group: ` + GN.map((n, i) => `${n} ${gCount[i].toLocaleString()}`).join(', '));
const boneGrid = X.makeGrid(boneW.P3, boneW.n, boneW.ids); // exact nearest, for the contact anchoring of cross-section shrink

// ---------------- femur geometry (original frame) ----------------
const FG = [6, 7].map((g) => {
  const sgn = g === 6 ? 1 : -1;
  let yMin = Infinity, yMax = -Infinity;
  for (let i = 0; i < boneW.n; i++) if (grpOfNode[boneW.ids[i]] === g) { const y = boneW.P3[i * 3 + 1]; if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
  let kx = 0, kz = 0, kc = 0, medial = Infinity;
  for (let i = 0; i < boneW.n; i++) if (grpOfNode[boneW.ids[i]] === g) {
    const y = boneW.P3[i * 3 + 1];
    if (y < yMin + 0.035) { kx += boneW.P3[i * 3]; kz += boneW.P3[i * 3 + 2]; kc++; }
    if (y > yMax - 0.07) { const m = sgn * (boneW.P3[i * 3] - MID); if (m < medial) medial = m; }
  }
  let hx = 0, hy = 0, hz = 0, hc = 0;
  for (let i = 0; i < boneW.n; i++) if (grpOfNode[boneW.ids[i]] === g && boneW.P3[i * 3 + 1] > yMax - 0.07 && sgn * (boneW.P3[i * 3] - MID) < medial + 0.035) { hx += boneW.P3[i * 3]; hy += boneW.P3[i * 3 + 1]; hz += boneW.P3[i * 3 + 2]; hc++; }
  const K = [kx / kc, yMin + 0.035 * 0.5, kz / kc], H = [hx / hc, hy / hc, hz / hc];
  return { g, sgn, yMin, yMax, K, H, K0x: S * K[0], K0y: S * K[1] };
});
const femurField = (fg, x, y, z, out) => {
  const px = S * x, py = S * y, pz = S * z, yK = fg.K[1];
  const th = -fg.sgn * FQ * smooth(yK + FR.from, yK + FR.to, y), c = Math.cos(th), s = Math.sin(th);
  const dx = px - fg.K0x, dy = py - fg.K0y;
  out[0] = fg.K0x + dx * c - dy * s + fg.sgn * FT * smooth(yK + FTR.from, yK + FTR.to, y);
  out[1] = fg.K0y + dx * s + dy * c; out[2] = pz;
};
const tmpF = [0, 0, 0];
log('\n== FEMUR GEOMETRY (original frame) and head displacement ==');
for (const fg of FG) {
  femurField(fg, fg.H[0], fg.H[1], fg.H[2], tmpF);
  fg.dHx = tmpF[0] - S * fg.H[0]; fg.dHy = tmpF[1] - S * fg.H[1];
  const tiltBefore = Math.atan2(fg.sgn * (fg.H[0] - fg.K[0]), fg.H[1] - fg.K[1]) * 180 / Math.PI; // + = head lateral of knee
  const tiltAfter = Math.atan2(fg.sgn * ((S * fg.H[0] + fg.dHx) - fg.K0x), (S * fg.H[1] + fg.dHy) - fg.K0y) * 180 / Math.PI;
  log(`${GN[fg.g]}: y ${fg.yMin.toFixed(3)}..${fg.yMax.toFixed(3)}; knee centre ${fg.K.map(v => v.toFixed(4)).join(', ')}; head centre estimate ${fg.H.map(v => v.toFixed(4)).join(', ')}; head displacement beyond uniform scale: lateral ${(fg.sgn * fg.dHx * 1000).toFixed(2)} mm, vertical ${(fg.dHy * 1000).toFixed(2)} mm; head-knee line tilt ${tiltBefore.toFixed(2)} -> ${tiltAfter.toFixed(2)} deg (+ = head lateral of knee)`);
}

// ---------------- axes for the contour field (original frame heights) ----------------
const spineRe = new RegExp(CT.spineAxis.regex);
const spineW = X.collect(json, bin, W, (ni, nm, mat) => isBoneMat(mat) && spineRe.test(nm));
const SB = CT.spineAxis.binHeight_m, NSB = Math.ceil(1.75 / SB) + 1, spZ = new Float64Array(NSB), spN = new Int32Array(NSB);
for (let i = 0; i < spineW.n; i++) { if (Math.abs(spineW.P3[i * 3]) > CT.spineAxis.absXMax_m) continue; const b = Math.round(spineW.P3[i * 3 + 1] / SB); if (b >= 0 && b < NSB) { spZ[b] += spineW.P3[i * 3 + 2]; spN[b]++; } }
{ let last = -1; for (let b = 0; b < NSB; b++) { if (spN[b]) { spZ[b] /= spN[b]; last = b; } } // fill empty bins from the nearest filled one, then smooth over 3 bins
  for (let b = 0; b < NSB; b++) if (!spN[b]) { let d = 1; while (d < NSB) { if (b - d >= 0 && spN[b - d]) { spZ[b] = spZ[b - d]; break; } if (b + d < NSB && spN[b + d]) { spZ[b] = spZ[b + d]; break; } d++; } }
  const t = Float64Array.from(spZ); for (let b = 1; b < NSB - 1; b++) spZ[b] = (t[b - 1] + t[b] + t[b + 1]) / 3; }
const spineZ = (yo) => { const f = yo / SB, b = Math.max(0, Math.min(NSB - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - b)); return spZ[b] * (1 - t) + spZ[b + 1] * t; };
log(`\ncontour axes: spinal axis from ${spineW.n.toLocaleString()} vertebral/sacral vertices; z at original y 0.9 / 1.1 / 1.3 / 1.5: ${[0.9, 1.1, 1.3, 1.5].map(y => (spineZ(y) * 1000).toFixed(1)).join(' / ')} mm`);
const TB = 0.01, NTB = 100, thAx = [0, 1].map(() => ({ x: new Float64Array(NTB), z: new Float64Array(NTB), n: new Int32Array(NTB) })); // thigh axis (v4 frame) per side per 1 cm of original height
for (const fg of FG) {
  const t = thAx[fg.g - 6], acc = Array.from({ length: NTB }, () => [0, 0, 0, 0]);
  for (let i = 0; i < boneW.n; i++) if (grpOfNode[boneW.ids[i]] === fg.g) { const b = Math.floor(boneW.P3[i * 3 + 1] / TB); if (b >= 0 && b < NTB) { acc[b][0] += boneW.P3[i * 3]; acc[b][1] += boneW.P3[i * 3 + 1]; acc[b][2] += boneW.P3[i * 3 + 2]; acc[b][3]++; } }
  for (let b = 0; b < NTB; b++) if (acc[b][3]) { femurField(fg, acc[b][0] / acc[b][3], acc[b][1] / acc[b][3], acc[b][2] / acc[b][3], tmpF); t.x[b] = tmpF[0]; t.z[b] = tmpF[2]; t.n[b] = 1; }
  let lo_ = NTB, hi_ = -1; for (let b = 0; b < NTB; b++) if (t.n[b]) { lo_ = Math.min(lo_, b); hi_ = Math.max(hi_, b); }
  for (let b = 0; b < NTB; b++) if (!t.n[b]) { const k = b < lo_ ? lo_ : b > hi_ ? hi_ : -1; if (k >= 0) { t.x[b] = t.x[k]; t.z[b] = t.z[k]; } else { let d = 1; while (!t.n[b - d] && !t.n[b + d]) d++; const k2 = t.n[b - d] ? b - d : b + d; t.x[b] = t.x[k2]; t.z[b] = t.z[k2]; } }
}
const thAxis = (side, yo, out) => { const t = thAx[side], f = yo / TB - 0.5, b = Math.max(0, Math.min(NTB - 2, Math.floor(f))), u = Math.max(0, Math.min(1, f - b)); out[0] = t.x[b] * (1 - u) + t.x[b + 1] * u; out[1] = t.z[b] * (1 - u) + t.z[b + 1] * u; };
log(`thigh axis (v4 frame) at original y 0.6: left x ${(thAxis(0, 0.6, tmpF), tmpF[0] * 1000).toFixed(1)} z ${(tmpF[1] * 1000).toFixed(1)} mm`);

// ---------------- arm rigid translation (follows the shoulder-girdle field at the humeral head) ----------------
const [GR0, GR1] = [P.shoulderGirdleBoneRampAbsX.zero, P.shoulderGirdleBoneRampAbsX.full];
const girdleX = (x, y) => MID + S * (1 + AsBone * ps(y) * smooth(GR0, GR1, Math.abs(x - MID))) * (x - MID); // v3 shoulder narrowing (used for the arm translation only)
const armDelta = [[0, 0, 0], [0, 0, 0]];
log('\n== ARM BONES: rigid translation (uniform scale s + this vector), from the humeral head ==');
for (const side of [0, 1]) {
  let ymax = -Infinity;
  const hn = []; json.nodes.forEach((n, ni) => { if (n.mesh != null && grpOfNode[ni] === side && /^Humerus\./.test(json.meshes[n.mesh].name)) hn.push(ni); });
  for (let i = 0; i < boneW.n; i++) if (hn.includes(boneW.ids[i]) && boneW.P3[i * 3 + 1] > ymax) ymax = boneW.P3[i * 3 + 1];
  let sx = 0, sy = 0, sz = 0, c = 0;
  for (let i = 0; i < boneW.n; i++) if (hn.includes(boneW.ids[i]) && boneW.P3[i * 3 + 1] > ymax - P.boneGroups.armHeadSampleDepth_m) { sx += boneW.P3[i * 3]; sy += boneW.P3[i * 3 + 1]; sz += boneW.P3[i * 3 + 2]; c++; }
  const head = [sx / c, sy / c, sz / c];
  armDelta[side] = [girdleX(head[0], head[1]) - S * head[0], 0, 0];
  log(`${GN[side]}: humeral head centre (original) ${head.map(v => v.toFixed(4)).join(', ')} (${c} vertices) -> translation x ${(armDelta[side][0] * 1000).toFixed(2)} mm`);
}

// ---------------- deformation fields ----------------
function fieldGroup(g, x, y, z, out) {
  if (g === 5) { // axial: ribs, costal cartilages, sternum, spine, skull, lower-leg bones ...
    out[0] = MID + S * (1 - NTH * pt(y)) * (x - MID); out[1] = S * (y + stDelta(x, y, z)); out[2] = S * z; return;
  }
  if (g <= 1) { out[0] = S * x + armDelta[g][0]; out[1] = S * y; out[2] = S * z; return; }
  if (g <= 3) { // shoulder girdle: lateral part = v3 biacromial narrowing, medial part (on the ribs) follows the ribcage
    const rm = smooth(GR0, GR1, Math.abs(x - MID));
    out[0] = MID + S * (1 + AsBone * ps(y) * rm - NTH * pt(y) * (1 - rm)) * (x - MID); out[1] = S * (y + stDelta(x, y, z) * (1 - rm)); out[2] = S * z; return;
  }
  if (g === 4) { // pelvis: v3 iliac flare + acetabulum follows the femoral head
    let ox = MID + S * (1 + AbBone * pbp(y)) * (x - MID), oy = S * y;
    if (ACET) {
      const w = smooth(AX0, AX1, Math.abs(x - MID)) * (1 - smooth(AY0, AY1, y)), f = x > MID ? FG[0] : FG[1];
      ox += f.dHx * w; oy += f.dHy * w;
    }
    out[0] = ox; out[1] = oy; out[2] = S * z; return;
  }
  femurField(FG[g - 6], x, y, z, out); // femurs
}
let yMinArm = Infinity;
for (let i = 0; i < boneW.n; i++) if (grpOfNode[boneW.ids[i]] <= 1 && boneW.P3[i * 3 + 1] < yMinArm) yMinArm = boneW.P3[i * 3 + 1];
const AF = P.armFollow.fadeBelowLowestArmBone_m;
log(`lowest arm-bone vertex y = ${yMinArm.toFixed(4)}; arm-follow fades in over ${AF * 1000} mm below it`);
const dd = new Float64Array(NG);
function fieldFree(x, y, z, out) { // soft tissue away from bone; dd[] holds this point's distance to each bone group
  const dArm = Math.min(dd[0], dd[1]), dBody = Math.min(dd[4], dd[5], dd[6], dd[7]);
  const rr = dArm / (dArm + dBody + 1e-9);
  const wA = (1 - smooth(P.armFollow.ratioFrom, P.armFollow.ratioTo, rr)) * (1 - smooth(P.armFollow.maxDistFrom_m, P.armFollow.maxDistTo_m, dArm)) * smooth(yMinArm - AF, yMinArm, y) * (1 - smooth(L.shoulder, L.neck, y));
  const ax = Math.abs(x - MID);
  const f = 1 + (AhSoft * ph(y) + AsSoft * ps(y) * smooth(SH0, SH1, ax) - NTH * pt(y) * (1 - smooth(TSL.from, TSL.to, ax))) * (1 - wA);
  const mx = MID + S * f * (x - MID);
  const ax2 = S * x + (x > MID ? armDelta[0][0] : armDelta[1][0]);
  out[0] = mx * (1 - wA) + ax2 * wA; out[1] = S * (y + stDelta(x, y, z) * (1 - wA)); out[2] = S * z;
}
const armW = (y) => { const dArm = Math.min(dd[0], dd[1]), dBody = Math.min(dd[4], dd[5], dd[6], dd[7]), rr = dArm / (dArm + dBody + 1e-9); return (1 - smooth(P.armFollow.ratioFrom, P.armFollow.ratioTo, rr)) * (1 - smooth(P.armFollow.maxDistFrom_m, P.armFollow.maxDistTo_m, dArm)) * smooth(yMinArm - AF, yMinArm, y) * (1 - smooth(L.shoulder, L.neck, y)); };
const KTX = CT.trunk.breadthKnots, KTZ = CT.trunk.depthKnots, KTH = CT.thigh.knots, KNK = CT.neck.knots, [HF, HT] = [CT.trunk.handoffToThigh_yo.from, CT.trunk.handoffToThigh_yo.to], [NX0, NX1] = [CT.neck.xFalloffAbsX_m.from, CT.neck.xFalloffAbsX_m.to];
const axL = [0, 0], axR = [0, 0];
function contour(x, y, z, out) { // x,y,z: original-frame point (distances dd[] belong to it); out: v4 position (female frame), displaced in place
  let dmin = Infinity; for (let g = 0; g < NG; g++) if (dd[g] < dmin) dmin = dd[g];
  const aw = 1 - armW(y), W_ = smooth(AN0, AN1, dmin) * aw, WN = smooth(NA0, NA1, dmin) * aw; if (W_ <= 1e-6 && WN <= 1e-6) return;
  let dx = 0, dz = 0; const wH = smooth(HF, HT, y);
  if (y > 0.76 && y < 1.3) { const fx = knot(KTX, y) * GTR, fz = knot(KTZ, y) * GTR; if (fx !== 0 || fz !== 0) { const zs = spineZ(y) * S; dx += wH * out[0] * fx * W_; dz += wH * (out[2] - zs) * fz * W_; } }
  if (y > 0.44 && y < HT) { const ft = knot(KTH, y) * GTH; if (ft !== 0) { thAxis(0, y, axL); thAxis(1, y, axR); const wl = smooth(-0.02, 0.02, out[0]); dx += (1 - wH) * ft * W_ * (wl * (out[0] - axL[0]) + (1 - wl) * (out[0] - axR[0])); dz += (1 - wH) * ft * W_ * (wl * (out[2] - axL[1]) + (1 - wl) * (out[2] - axR[1])); } }
  if (y > KNK[0][0] && y < KNK[KNK.length - 1][0]) { const fn = knot(KNK, y) * GNK * (1 - smooth(NX0, NX1, Math.abs(out[0]))); if (fn !== 0) { const zn = spineZ(y) * S; dx += out[0] * fn * WN; dz += (out[2] - zn) * fn * NDS * WN; } }
  out[0] += dx; out[2] += dz;
}
const kk = new Float64Array(NG), kr = new Float64Array(NG), tmp = [0, 0, 0];
function F(x, y, z, cs, cw, mode, out) { // mode: -1 soft tissue, 0..7 bone group
  if (mode >= 0) { fieldGroup(mode, x, y, z, out); return; }
  if (cs) {
    const dx = x - cs.c0, dy = y - cs.c1, dz = z - cs.c2;
    const s = dx * cs.a0 + dy * cs.a1 + dz * cs.a2;
    let t = (s - cs.tmin) * cs.inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const k = 1 - cs.amt * cw * (P.muscle.crossSectionEndTaper ? Math.sin(Math.PI * t) : 1);
    x = cs.c0 + s * cs.a0 + k * (dx - s * cs.a0); y = cs.c1 + s * cs.a1 + k * (dy - s * cs.a1); z = cs.c2 + s * cs.a2 + k * (dz - s * cs.a2);
  }
  let free = 1, sum = 0, ox = 0, oy = 0, oz = 0, dmin = Infinity;
  for (let g = 0; g < NG; g++) {
    const d = X.sampleField(dist[g], lo, dim, VOX, x, y, z);
    dd[g] = d; kr[g] = 1 - smooth(D0, D1, d); free *= (1 - kr[g]);
  }
  for (const g of DOMG) if (dd[g] < dmin) dmin = dd[g]; // nearest of the priority groups (pelvis, femurs)
  const strength = DOM ? 1 - smooth(D0, D1, dmin) : 0; // contact dominance: near a priority bone, groups much farther than it fade out (a group closer than it is never reduced)
  for (let g = 0; g < NG; g++) kk[g] = kr[g] * (1 - strength * smooth(DL0, DL1, dd[g] - dmin));
  for (let g = 0; g < NG; g++) {
    if (kk[g] <= 0) continue;
    fieldGroup(g, x, y, z, tmp); ox += kk[g] * tmp[0]; oy += kk[g] * tmp[1]; oz += kk[g] * tmp[2]; sum += kk[g];
  }
  if (free > 0) { fieldFree(x, y, z, tmp); ox += free * tmp[0]; oy += free * tmp[1]; oz += free * tmp[2]; sum += free; }
  out[0] = ox / sum; out[1] = oy / sum; out[2] = oz / sum;
  if (GON && CON) contour(x, y, z, out);
}

// ---------------- fascia: follows the muscles under it ----------------
const MH = P.fasciaExtraShrink.muscleHeightLimitOriginalY_m, FRAD = val('followRadius_m', P.fasciaExtraShrink.followRadius_m), FFULL = val('followFullWithin_m', P.fasciaExtraShrink.followFullWithin_m), FSIG = val('followSigma_m', P.fasciaExtraShrink.followSigma_m);
const mus = { p: [], r: [], n: [] }; // original muscle belly vertices below MH: position, displacement beyond the uniform scale, unit world normal
let mg = null, fStat = { n: 0, c: 0, cFull: 0, noMuscle: 0, adjMax: 0, adjSum: 0, snugSum: 0, snugN: 0 };
function neighbours(g, x, y, z, R, cb) {
  const { dim: gd, head, next, P3, cell, lo: gl } = g, rc = Math.ceil(R / cell), cx = Math.floor((x - gl[0]) / cell), cy = Math.floor((y - gl[1]) / cell), cz = Math.floor((z - gl[2]) / cell), R2 = R * R;
  for (let dz = -rc; dz <= rc; dz++) for (let dy = -rc; dy <= rc; dy++) for (let dx = -rc; dx <= rc; dx++) {
    const X_ = cx + dx, Y_ = cy + dy, Z_ = cz + dz;
    if (X_ < 0 || Y_ < 0 || Z_ < 0 || X_ >= gd[0] || Y_ >= gd[1] || Z_ >= gd[2]) continue;
    for (let i = head[(Z_ * gd[1] + Y_) * gd[0] + X_]; i !== -1; i = next[i]) {
      const d2 = (P3[i * 3] - x) ** 2 + (P3[i * 3 + 1] - y) ** 2 + (P3[i * 3 + 2] - z) ** 2;
      if (d2 <= R2) cb(i, Math.sqrt(d2));
    }
  }
}
function fasciaAdjust(x, y, z, o) { // o = base field result (modified in place)
  fStat.n++;
  let sw = 0, rx_ = 0, ry_ = 0, rz_ = 0, dmin = Infinity;
  neighbours(mg, x, y, z, FRAD, (i, d) => { // Gaussian kernel: a smooth average (nearest-vertex weights crumpled the sheet in the first try)
    const w = Math.exp(-(d / FSIG) * (d / FSIG)); sw += w; rx_ += w * mus.r[i * 3]; ry_ += w * mus.r[i * 3 + 1]; rz_ += w * mus.r[i * 3 + 2];
    if (d < dmin) dmin = d;
  });
  if (sw < 1e-12) { fStat.noMuscle++; return; }
  const c = 1 - smooth(FFULL, FRAD, dmin); // 1 when a muscle vertex is within FFULL, 0 at FRAD (dmin is continuous in position)
  if (c >= 0.999) fStat.cFull++; fStat.c += c;
  const k = c * (1 + FEX); // moves like the muscles beyond the uniform scale, plus FEX extra of the same adjustment
  const tx = S * x + rx_ / sw, ty = S * y + ry_ / sw, tz = S * z + rz_ / sw;
  const ax = o[0] + k * (tx - o[0]), ay = o[1] + k * (ty - o[1]), az = o[2] + k * (tz - o[2]);
  const adj = Math.hypot(ax - o[0], ay - o[1], az - o[2]); fStat.adjSum += adj; if (adj > fStat.adjMax) fStat.adjMax = adj;
  o[0] = ax; o[1] = ay; o[2] = az;
}

// ---------------- main loop ----------------
const records = [], skippedCS = [], trunkKeepChanged = [], softRecs = []; let worst = null;
let globalMinDet = Infinity, globalMaxDet = -Infinity, nonFinite = 0, vtxTotal = 0, anchored = 0, relieved = 0, musV = 0;
const maxRaw = { d: 0 }, maxRes = { d: 0 };
const o = [0, 0, 0], o4 = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0];
const E = 1e-4, tStart = Date.now();
const isFasciaNode = (ni) => json.nodes[ni].mesh != null && FASCIA.some(r => r.test(json.meshes[json.nodes[ni].mesh].name));
const order = []; json.nodes.forEach((n, ni) => { if (!isFasciaNode(ni)) order.push(ni); }); json.nodes.forEach((n, ni) => { if (isFasciaNode(ni)) order.push(ni); });
const fasciaPrims = [];
let lastWasFascia = false;
order.forEach((ni) => {
  const node = json.nodes[ni];
  if (node.mesh == null) return;
  const fascia = FASCIA_ON(ni);
  if (fascia && !lastWasFascia) { // all other nodes are done: build the muscle grid
    const n = mus.p.length / 3;
    mg = X.makeGrid(Float32Array.from(mus.p), n, new Int32Array(n));
    log(`\nfascia: ${n.toLocaleString()} muscle belly vertices below original y ${MH} indexed`);
    lastWasFascia = true;
  }
  const mesh = json.meshes[node.mesh];
  const M = W[ni], Mi = G.invertMat(M);
  const prims = mesh.primitives.map(p => ({ p, mat: mats[p.material], pos: G.readVec3(json, bin, p.attributes.POSITION), nrm: G.readVec3(json, bin, p.attributes.NORMAL) }));
  for (const qq of prims) {
    qq.w = new Float64Array(qq.pos.length);
    for (let i = 0; i < qq.pos.length; i += 3) { const w = G.xformPoint(M, qq.pos[i], qq.pos[i + 1], qq.pos[i + 2]); qq.w[i] = w[0]; qq.w[i + 1] = w[1]; qq.w[i + 2] = w[2]; }
    qq.isBone = isBoneMat(qq.mat);
    qq.mode = qq.isBone ? grpOfNode[ni] : -1;
    qq.isMusc = !qq.isBone && P.muscle.muscleMaterials.includes(qq.mat);
    qq.isBelly = qq.mat === 'Muscles.001';
  }
  let cs = null;
  if (prims.some(x => x.isBelly)) {
    const mp = prims.filter(x => x.isBelly);
    const total = mp.reduce((s, x) => s + x.w.length / 3, 0), stride = Math.max(1, Math.floor(total / 40000));
    const pts = []; let c = 0;
    for (const x of mp) for (let i = 0; i < x.w.length / 3; i++, c++) if (c % stride === 0) pts.push(x.w[i * 3], x.w[i * 3 + 1], x.w[i * 3 + 2]);
    const { axis, mean } = X.principalAxis(pts, pts.length / 3);
    let tmin = Infinity, tmax = -Infinity;
    for (const x of mp) for (let i = 0; i < x.w.length; i += 3) {
      const s = (x.w[i] - mean[0]) * axis[0] + (x.w[i + 1] - mean[1]) * axis[1] + (x.w[i + 2] - mean[2]) * axis[2];
      if (s < tmin) tmin = s; if (s > tmax) tmax = s;
    }
    const [b0, b1] = P.muscle.blendLowerToUpperWorldY, [n0, n1] = P.muscle.noChangeAboveWorldY;
    const fac = cLower + (cUpper - cLower) * smooth(b0, b1, mean[1]);
    const rs = [];
    for (const x of mp) for (let i = 0; i < x.w.length; i += 3) {
      const dx = x.w[i] - mean[0], dy = x.w[i + 1] - mean[1], dz = x.w[i + 2] - mean[2], s = dx * axis[0] + dy * axis[1] + dz * axis[2];
      rs.push(Math.hypot(dx - s * axis[0], dy - s * axis[1], dz - s * axis[2]));
    }
    rs.sort((p1, p2) => p1 - p2);
    const r95 = rs[Math.floor(rs.length * 0.95)];
    let keep = 1 - smooth(P.muscle.skipCrossSectionIfPerpRadius95_m.smoothFrom, P.muscle.skipCrossSectionIfPerpRadius95_m.smoothTo, r95);
    if (TNS_ON && TRUNKNS.some(r => r.test(mesh.name))) { if (keep > 0.001) trunkKeepChanged.push(mesh.name.replace(/_Generated.*|_grp.*|_Cube.*|_Plane.*/, '') + ` (v4 keep ${keep.toFixed(2)})`); keep = 0; }
    const resid = 1 + (fac - 1) * (1 - smooth(n0, n1, mean[1])) * keep;
    if (keep < 0.999) skippedCS.push(mesh.name.replace(/_Generated.*|_grp.*|_Cube.*|_Plane.*/, '') + ` (r95 ${(r95 * 1000).toFixed(0)} mm, keep ${keep.toFixed(2)})`);
    cs = { a0: axis[0], a1: axis[1], a2: axis[2], c0: mean[0], c1: mean[1], c2: mean[2], tmin, inv: 1 / (tmax - tmin), amt: 1 - resid, resid };
  }
  const kind = prims.some(x => x.isBone) ? 'bone:' + GN[grpOfNode[ni]] : fascia ? 'fascia' : cs ? 'muscle' : 'soft';
  const rec = {
    ni, name: mesh.name, kind, nv: 0, cs, minDet: Infinity, minDetPos: null, nBelow: 0, belowLo: [Infinity, Infinity, Infinity], belowHi: [-Infinity, -Infinity, -Infinity],
    bbB: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], bbA: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], cB: [0, 0, 0], cA: [0, 0, 0], dispMax: 0,
    expectedDet: S ** 3 * (cs ? cs.resid ** 2 : 1),
  };
  for (const qq of prims) {
    const n = qq.w.length / 3, useCs = qq.isMusc ? cs : null;
    const newPos = new Float32Array(qq.pos.length), newNrm = new Float32Array(qq.nrm.length);
    const adjustFascia = fascia && FASC;
    const p4arr = (qq.mode < 0 && CON && NPEN) ? new Float32Array(n * 3) : null;
    for (let i = 0; i < n; i++) {
      const x = qq.w[i * 3], y = qq.w[i * 3 + 1], z = qq.w[i * 3 + 2];
      let cwv = 1;
      if (useCs) { cwv = smooth(CZ, CF, X.nearest(boneGrid, x, y, z, 2).d); musV++; if (cwv < 1) anchored++; }
      if (useCs && P.compressionRelief.enabled && useCs.amt > 0) {
        // blend-only determinant here (no cross-section step)
        F(x + E, y, z, null, 1, -1, a); F(x - E, y, z, null, 1, -1, b);
        const e00 = (a[0] - b[0]) / (2 * E), e01 = (a[1] - b[1]) / (2 * E), e02 = (a[2] - b[2]) / (2 * E);
        F(x, y + E, z, null, 1, -1, a); F(x, y - E, z, null, 1, -1, b);
        const e10 = (a[0] - b[0]) / (2 * E), e11 = (a[1] - b[1]) / (2 * E), e12 = (a[2] - b[2]) / (2 * E);
        F(x, y, z + E, null, 1, -1, a); F(x, y, z - E, null, 1, -1, b);
        const e20 = (a[0] - b[0]) / (2 * E), e21 = (a[1] - b[1]) / (2 * E), e22 = (a[2] - b[2]) / (2 * E);
        const detB = e00 * (e11 * e22 - e12 * e21) - e01 * (e10 * e22 - e12 * e20) + e02 * (e10 * e21 - e11 * e20);
        const dTarget = S ** 3 * (1 - useCs.amt) ** 2;
        const aMax = detB > dTarget ? 1 - Math.sqrt(dTarget / detB) : 0;
        let tt = ((x - useCs.c0) * useCs.a0 + (y - useCs.c1) * useCs.a1 + (z - useCs.c2) * useCs.a2 - useCs.tmin) * useCs.inv; tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
        const want = useCs.amt * cwv * (P.muscle.crossSectionEndTaper ? Math.sin(Math.PI * tt) : 1);
        if (want > aMax) { cwv *= aMax / want; relieved++; }
      }
      const mode = qq.mode;
      F(x, y, z, useCs, cwv, mode, o);
      if (mode < 0 && CON && NPEN) { GON = false; F(x, y, z, useCs, cwv, -1, o4); GON = true; p4arr[i * 3] = o4[0]; p4arr[i * 3 + 1] = o4[1]; p4arr[i * 3 + 2] = o4[2]; }
      F(x + E, y, z, useCs, cwv, mode, a); F(x - E, y, z, useCs, cwv, mode, b);
      const c00 = (a[0] - b[0]) / (2 * E), c01 = (a[1] - b[1]) / (2 * E), c02 = (a[2] - b[2]) / (2 * E);
      F(x, y + E, z, useCs, cwv, mode, a); F(x, y - E, z, useCs, cwv, mode, b);
      const c10 = (a[0] - b[0]) / (2 * E), c11 = (a[1] - b[1]) / (2 * E), c12 = (a[2] - b[2]) / (2 * E);
      F(x, y, z + E, useCs, cwv, mode, a); F(x, y, z - E, useCs, cwv, mode, b);
      const c20 = (a[0] - b[0]) / (2 * E), c21 = (a[1] - b[1]) / (2 * E), c22 = (a[2] - b[2]) / (2 * E);
      const k00 = c11 * c22 - c12 * c21, k01 = c12 * c20 - c10 * c22, k02 = c10 * c21 - c11 * c20;
      const k10 = c21 * c02 - c22 * c01, k11 = c22 * c00 - c20 * c02, k12 = c20 * c01 - c21 * c00;
      const k20 = c01 * c12 - c02 * c11, k21 = c02 * c10 - c00 * c12, k22 = c00 * c11 - c01 * c10;
      const det = c00 * k00 + c01 * k01 + c02 * k02;
      if (det < globalMinDet) { globalMinDet = det; worst = { x, y, z, cs: useCs, cw: cwv, mode, name: mesh.name }; }
      if (det > globalMaxDet) globalMaxDet = det;
      if (det < rec.minDet) { rec.minDet = det; rec.minDetPos = [x, y, z, o[0], o[1], o[2]]; }
      if (det < 0.6) { rec.nBelow++; if (x < rec.belowLo[0]) rec.belowLo[0] = x; if (y < rec.belowLo[1]) rec.belowLo[1] = y; if (z < rec.belowLo[2]) rec.belowLo[2] = z; if (x > rec.belowHi[0]) rec.belowHi[0] = x; if (y > rec.belowHi[1]) rec.belowHi[1] = y; if (z > rec.belowHi[2]) rec.belowHi[2] = z; }
      const nlx = qq.nrm[i * 3], nly = qq.nrm[i * 3 + 1], nlz = qq.nrm[i * 3 + 2];
      const nw0 = Mi[0] * nlx + Mi[1] * nly + Mi[2] * nlz, nw1 = Mi[4] * nlx + Mi[5] * nly + Mi[6] * nlz, nw2 = Mi[8] * nlx + Mi[9] * nly + Mi[10] * nlz;
      let nd0 = nw0 * k00 + nw1 * k10 + nw2 * k20, nd1 = nw0 * k01 + nw1 * k11 + nw2 * k21, nd2 = nw0 * k02 + nw1 * k12 + nw2 * k22;
      if (det < 0) { nd0 = -nd0; nd1 = -nd1; nd2 = -nd2; }
      const nb0 = M[0] * nd0 + M[1] * nd1 + M[2] * nd2, nb1 = M[4] * nd0 + M[5] * nd1 + M[6] * nd2, nb2 = M[8] * nd0 + M[9] * nd1 + M[10] * nd2;
      const nlen = Math.hypot(nb0, nb1, nb2) || 1;
      newNrm[i * 3] = nb0 / nlen; newNrm[i * 3 + 1] = nb1 / nlen; newNrm[i * 3 + 2] = nb2 / nlen;
      if (qq.isBelly && y < MH && !fascia) { // remember where this muscle vertex was and how it moved beyond the uniform scale, for the fascia pass
        const wl = Math.hypot(nw0, nw1, nw2) || 1;
        mus.p.push(x, y, z); mus.r.push(o[0] - S * x, o[1] - S * y, o[2] - S * z); mus.n.push(nw0 / wl, nw1 / wl, nw2 / wl);
      }
      if (adjustFascia) fasciaAdjust(x, y, z, o);
      newPos[i * 3] = Mi[0] * o[0] + Mi[4] * o[1] + Mi[8] * o[2] + Mi[12];
      newPos[i * 3 + 1] = Mi[1] * o[0] + Mi[5] * o[1] + Mi[9] * o[2] + Mi[13];
      newPos[i * 3 + 2] = Mi[2] * o[0] + Mi[6] * o[1] + Mi[10] * o[2] + Mi[14];
      const d = Math.hypot(o[0] - x, o[1] - y, o[2] - z), dres = Math.hypot(o[0] - S * x, o[1] - S * y, o[2] - S * z);
      if (d > rec.dispMax) rec.dispMax = d;
      if (d > maxRaw.d) { maxRaw.d = d; maxRaw.name = mesh.name; maxRaw.vi = i; maxRaw.p = [x, y, z]; maxRaw.o = [o[0], o[1], o[2]]; maxRaw.kind = kind; }
      if (dres > maxRes.d) { maxRes.d = dres; maxRes.name = mesh.name; maxRes.vi = i; maxRes.p = [x, y, z]; maxRes.o = [o[0], o[1], o[2]]; maxRes.kind = kind; }
      rec.nv++; rec.cB[0] += x; rec.cB[1] += y; rec.cB[2] += z; rec.cA[0] += o[0]; rec.cA[1] += o[1]; rec.cA[2] += o[2];
      const bb = rec.bbB, ba = rec.bbA;
      if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (z < bb[2]) bb[2] = z; if (x > bb[3]) bb[3] = x; if (y > bb[4]) bb[4] = y; if (z > bb[5]) bb[5] = z;
      if (o[0] < ba[0]) ba[0] = o[0]; if (o[1] < ba[1]) ba[1] = o[1]; if (o[2] < ba[2]) ba[2] = o[2]; if (o[0] > ba[3]) ba[3] = o[0]; if (o[1] > ba[4]) ba[4] = o[1]; if (o[2] > ba[5]) ba[5] = o[2];
    }
    if (p4arr) softRecs.push({ name: mesh.name, acc: qq.p.attributes.POSITION, n, w0: qq.w, p4: p4arr, M, Mi, fascia });
    if (fascia) fasciaPrims.push({ name: mesh.name, idx: qq.p.indices, pos0: qq.w, newPos, M, Mi });
    for (let i = 0; i < newPos.length; i++) if (!Number.isFinite(newPos[i]) || !Number.isFinite(newNrm[i])) nonFinite++;
    G.writeVec3(newJson, newBin, qq.p.attributes.POSITION, newPos);
    G.writeVec3(newJson, newBin, qq.p.attributes.NORMAL, newNrm);
    const mm = G.minMax(newPos);
    newJson.accessors[qq.p.attributes.POSITION].min = mm.min.map(Math.fround);
    newJson.accessors[qq.p.attributes.POSITION].max = mm.max.map(Math.fround);
    vtxTotal += n;
  }
  for (let k = 0; k < 3; k++) { rec.cB[k] /= rec.nv; rec.cA[k] /= rec.nv; }
  records.push(rec);
});
function FASCIA_ON(ni) { return isFasciaNode(ni); }
function readIdx(accIdx) { // triangle index accessor of a primitive (scalar, any integer width)
  const a = json.accessors[accIdx], bv = json.bufferViews[a.bufferView], sz = a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1, stride = bv.byteStride || sz, start = (bv.byteOffset || 0) + (a.byteOffset || 0), out = new Uint32Array(a.count);
  for (let i = 0; i < a.count; i++) { const o = start + i * stride; out[i] = sz === 4 ? bin.readUInt32LE(o) : sz === 2 ? bin.readUInt16LE(o) : bin.readUInt8(o); }
  return out;
}
log(`\ndeformed ${vtxTotal.toLocaleString()} vertices in ${records.length} nodes, ${((Date.now() - tStart) / 1000).toFixed(0)} s`);
log(`compression relief reduced the shrink at ${relieved.toLocaleString()} muscle vertices`);
log(`contact anchoring of cross-section shrink: ${anchored.toLocaleString()} of ${musV.toLocaleString()} muscle vertices`);
log(`cross-section shrink reduced or skipped for ${skippedCS.length} wrap-around/sheet muscles: ${skippedCS.join('; ')}`);
if (FASC && fStat.n) {
  log(`fascia (${fStat.n.toLocaleString()} vertices): no muscle within ${FRAD * 1000} mm for ${fStat.noMuscle}; full follow weight (muscle within ${FFULL * 1000} mm) for ${(100 * fStat.cFull / fStat.n).toFixed(1)} %, mean follow weight ${(fStat.c / fStat.n).toFixed(3)}; mean adjustment beyond the base field ${(1000 * fStat.adjSum / fStat.n).toFixed(2)} mm, max ${(1000 * fStat.adjMax).toFixed(2)} mm`);
  for (const fp of fasciaPrims) { // edge-length distortion of the fascia sheet (catches crumpling): new edge length / (s * old edge length)
    const ia = readIdx(fp.idx);
    const ratios = [];
    for (let t = 0; t < ia.length; t += 3 * 7) for (let e = 0; e < 3; e++) {
      const u = ia[t + e], v = ia[t + (e + 1) % 3]; if (u === undefined || v === undefined) continue;
      const l0 = Math.hypot(fp.pos0[u * 3] - fp.pos0[v * 3], fp.pos0[u * 3 + 1] - fp.pos0[v * 3 + 1], fp.pos0[u * 3 + 2] - fp.pos0[v * 3 + 2]); if (l0 < 1e-5) continue;
      const w = (i) => { const q = fp.newPos; const m = fp.M; return [m[0] * q[i * 3] + m[4] * q[i * 3 + 1] + m[8] * q[i * 3 + 2] + m[12], m[1] * q[i * 3] + m[5] * q[i * 3 + 1] + m[9] * q[i * 3 + 2] + m[13], m[2] * q[i * 3] + m[6] * q[i * 3 + 1] + m[10] * q[i * 3 + 2] + m[14]]; };
      const A_ = w(u), B_ = w(v); ratios.push(Math.hypot(A_[0] - B_[0], A_[1] - B_[1], A_[2] - B_[2]) / (S * l0));
    }
    ratios.sort((p1, p2) => p1 - p2); const qf = (p) => ratios[Math.min(ratios.length - 1, Math.floor(p * ratios.length))];
    log(`  ${fp.name.replace(/_Generated.*/, '')}: edge length ratio new/(s*old) over ${ratios.length} sampled edges: min ${ratios[0].toFixed(3)}  p1 ${qf(0.01).toFixed(3)}  median ${qf(0.5).toFixed(3)}  p99 ${qf(0.99).toFixed(3)}  max ${ratios[ratios.length - 1].toFixed(3)}`);
  }
}
if (CON && NPEN) {
  const NPR = CT.nonPenetration.searchRadius_m, MV = CT.nonPenetration.minMovedMm / 1000;
  const bN = X.collect(newJson, newBin, W, bonePred); // bones after deformation (world positions + unit normals), same order as boneW
  const st = { soft: 0, moved: 0, near: 0, corrected: 0, sum: 0, max: 0, byMesh: new Map() };
  for (const r of softRecs) {
    if (r.fascia && CT.nonPenetration.skipFascia) continue; // the fascia has no bone contact of its own and follows the (constrained) muscles; per-vertex pushes crumpled the sheet
    const pos = G.readVec3(newJson, newBin, r.acc), M = r.M, Mi = r.Mi; let changed = false;
    for (let i = 0; i < r.n; i++) {
      st.soft++;
      let wx = M[0] * pos[i * 3] + M[4] * pos[i * 3 + 1] + M[8] * pos[i * 3 + 2] + M[12], wy = M[1] * pos[i * 3] + M[5] * pos[i * 3 + 1] + M[9] * pos[i * 3 + 2] + M[13], wz = M[2] * pos[i * 3] + M[6] * pos[i * 3 + 1] + M[10] * pos[i * 3 + 2] + M[14];
      const px = r.p4[i * 3], py = r.p4[i * 3 + 1], pz = r.p4[i * 3 + 2];
      if (Math.hypot(wx - px, wy - py, wz - pz) < MV) continue; st.moved++;
      const x0 = r.w0[i * 3], y0 = r.w0[i * 3 + 1], z0 = r.w0[i * 3 + 2], q = X.nearest(boneGrid, x0, y0, z0, 3);
      if (q.i < 0 || q.d > NPR) continue; st.near++;
      const k = q.i * 3, d0 = (x0 - boneW.P3[k]) * boneW.N3[k] + (y0 - boneW.P3[k + 1]) * boneW.N3[k + 1] + (z0 - boneW.P3[k + 2]) * boneW.N3[k + 2];
      const nx = bN.N3[k], ny = bN.N3[k + 1], nz = bN.N3[k + 2], qx = bN.P3[k], qy = bN.P3[k + 1], qz = bN.P3[k + 2];
      const d4 = (px - qx) * nx + (py - qy) * ny + (pz - qz) * nz, d5 = (wx - qx) * nx + (wy - qy) * ny + (wz - qz) * nz, allowed = Math.min(S * d0, d4, 0);
      if (d5 < allowed - 1e-6) { const push = allowed - d5; wx += push * nx; wy += push * ny; wz += push * nz; st.corrected++; st.sum += push; if (push > st.max) st.max = push; st.byMesh.set(r.name, (st.byMesh.get(r.name) || 0) + 1);
        pos[i * 3] = Mi[0] * wx + Mi[4] * wy + Mi[8] * wz + Mi[12]; pos[i * 3 + 1] = Mi[1] * wx + Mi[5] * wy + Mi[9] * wz + Mi[13]; pos[i * 3 + 2] = Mi[2] * wx + Mi[6] * wy + Mi[10] * wz + Mi[14]; changed = true; }
    }
    if (changed) { G.writeVec3(newJson, newBin, r.acc, pos); const mm = G.minMax(pos); newJson.accessors[r.acc].min = mm.min.map(Math.fround); newJson.accessors[r.acc].max = mm.max.map(Math.fround); }
  }
  log(`\nnon-penetration pass: ${st.soft.toLocaleString()} soft vertices, ${st.moved.toLocaleString()} moved more than ${CT.nonPenetration.minMovedMm} mm relative to v4, ${st.near.toLocaleString()} of those within ${NPR * 1000} mm of a bone, ${st.corrected.toLocaleString()} corrected (mean push ${(1000 * st.sum / Math.max(1, st.corrected)).toFixed(3)} mm, max ${(1000 * st.max).toFixed(3)} mm) in ${st.byMesh.size} meshes`);
  log('  most corrected meshes: ' + [...st.byMesh].sort((u, v) => v[1] - u[1]).slice(0, 8).map(([n, c]) => n.replace(/_Generated.*|_Cube.*|_Plane.*/, '') + ' ' + c).join('; '));
  fs.writeFileSync(path.join(REPDIR, TAG + 'nonpenetration.json'), JSON.stringify({ soft: st.soft, moved: st.moved, near: st.near, corrected: st.corrected, meanPush_mm: 1000 * st.sum / Math.max(1, st.corrected), maxPush_mm: 1000 * st.max, meshes: [...st.byMesh] }, null, 1));
}
log(`trunk muscles whose long-axis shrink was switched off for v5 (v4 value in brackets): ${trunkKeepChanged.length ? trunkKeepChanged.join('; ') : 'none (all were already skipped by the wrap-around rule)'}`);
G.writeGlb(OUT, newJson, newBin);
log(`wrote ${OUT}`);

// ---------------- Jacobian determinant < 0.6 ----------------
const fmt = (v) => v.map(t => t.toFixed(4)).join(' ');
const below = records.filter(r => r.nBelow > 0).sort((x, y) => x.minDet - y.minDet);
const rows = ['mesh,kind,vertices,verts_below_0.6,fraction_below,min_det,expected_min_det_from_design,min_det_over_expected,min_det_vertex_world_before_xyz,min_det_vertex_world_after_xyz,below_bbox_lo_xyz,below_bbox_hi_xyz'];
for (const r of below) rows.push([r.name, r.kind, r.nv, r.nBelow, (r.nBelow / r.nv).toFixed(4), r.minDet.toFixed(4), r.expectedDet.toFixed(4), (r.minDet / r.expectedDet).toFixed(3), r.minDetPos.slice(0, 3).map(v => v.toFixed(4)).join(' '), r.minDetPos.slice(3).map(v => v.toFixed(4)).join(' '), r.belowLo.map(v => v.toFixed(3)).join(' '), r.belowHi.map(v => v.toFixed(3)).join(' ')].join(','));
fs.writeFileSync(path.join(REPDIR, TAG + 'jacobian-below-0.6.csv'), rows.join('\n') + '\n');
log('\n== JACOBIAN DETERMINANT < 0.6 ==');
log(`meshes with at least one vertex below 0.6: ${below.length} of ${records.length}  (full list: ${path.relative(root, path.join(REPDIR, TAG + 'jacobian-below-0.6.csv'))})`);
const byKind = {}; for (const r of below) byKind[r.kind.split(':')[0]] = (byKind[r.kind.split(':')[0]] || 0) + 1;
log('by kind: ' + JSON.stringify(byKind));
log(`meshes with a vertex below 0.55: ${records.filter(r => r.minDet < 0.55).length}`);
log(`design target: uniform scale alone gives det ${(S ** 3).toFixed(4)}; muscle volume target (s^3 c^2) is ${(S ** 3 * cUpper ** 2).toFixed(4)} upper / ${(S ** 3 * cLower ** 2).toFixed(4)} lower.`);
const unexpl = below.filter(r => r.minDet < 0.9 * r.expectedDet);
log(`meshes whose min det is more than 10% below what the design predicts for them: ${unexpl.length}`);
for (const r of unexpl.slice(0, 25)) log(`  ${r.name.slice(0, 50).padEnd(52)} ${r.kind.padEnd(14)} minDet ${r.minDet.toFixed(3)} (design ${r.expectedDet.toFixed(3)}) at world ${r.minDetPos.slice(0, 3).map(v => v.toFixed(3)).join(', ')}  ${r.nBelow}/${r.nv} verts`);
log('lowest 12 overall:');
for (const r of below.slice(0, 12)) log(`  ${r.name.slice(0, 50).padEnd(52)} ${r.kind.padEnd(14)} minDet ${r.minDet.toFixed(3)} (design ${r.expectedDet.toFixed(3)}) at world ${r.minDetPos.slice(0, 3).map(v => v.toFixed(3)).join(', ')}`);
log(`maximum determinant over all vertices: ${globalMaxDet.toFixed(4)} (expansion; the pelvic field stretches the pubic rami and ischium laterally)`);

// ---------------- displacement maxima ----------------
log('\n== LARGEST VERTEX DISPLACEMENT ==');
const hMax = Math.max(...records.map(r => r.bbB[4]));
log(`raw maximum: ${(maxRaw.d * 1000).toFixed(1)} mm  mesh ${maxRaw.name} (${maxRaw.kind}) vertex #${maxRaw.vi}  original world ${fmt(maxRaw.p)} -> ${fmt(maxRaw.o)}`);
log(`maximum AFTER removing the uniform scale (|F(p) - s p|): ${(maxRes.d * 1000).toFixed(2)} mm  mesh ${maxRes.name} (${maxRes.kind}) vertex #${maxRes.vi}  original world ${fmt(maxRes.p)} -> ${fmt(maxRes.o)}`);
log('\n== NUMERIC SANITY ==');
log(`Jacobian determinant over all ${vtxTotal.toLocaleString()} vertices (fascia: base field only): min ${globalMinDet.toFixed(4)}, max ${globalMaxDet.toFixed(4)} (uniform scale alone: ${(S ** 3).toFixed(4)}; must stay > 0)`);
log(`non-finite values written: ${nonFinite}`);
fs.writeFileSync(path.join(REPDIR, TAG + 'build-report.txt'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(REPDIR, TAG + 'derived.json'), JSON.stringify({ status: 'PLACEHOLDER - pending doctor/anatomist validation', overrides: OV, S, Rbia, Rdel, Rhip, Rcri, cUpper, cLower, armDelta, femur: FG.map(f => ({ group: GN[f.g], K: f.K, H: f.H, dHx: f.dHx, dHy: f.dHy })) }, null, 2));
