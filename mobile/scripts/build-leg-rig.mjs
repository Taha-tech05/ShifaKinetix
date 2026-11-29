// Builds src/data/leg_rig.json: the rig of the knee, ankle and lower-back movement animations, computed from the lite packs.
// Usage (from mobile/): node scripts/build-leg-rig.mjs          writes the file
//                        node scripts/build-leg-rig.mjs --check  fails if the file is out of date
// The packs are only read. Joint points come from the bones; every mesh is put in one rigid piece by explicit rules.
// A muscle that crosses a joint goes with one side of it: rigid pieces, no skinning. Software geometry, not anatomy teaching.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'src', 'data', 'leg_rig.json');
/** At leg height the arms hang further than this from the midline; the legs do not reach it. */
const ARM_X = 0.168;
const r4 = (v) => Math.round(v * 10000) / 10000;

function meshes(file) {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'models', 'pack', file), 'utf8'));
  const found = [];
  for (const p of meta.parts) {
    for (const e of p.meshes) {
      const b = e.slice(5, 11);
      const lo = [0, 1, 2].map((i) => p.center[i] + b[i] * p.half[i]);
      const hi = [0, 1, 2].map((i) => p.center[i] + b[3 + i] * p.half[i]);
      found.push({ name: e[0], plain: e[0].replace(/_Generated.*$|_(Cube|Cone|Plane|Cylinder|BezierCurve|Sphere|Circle)\d+.*$/i, '').toLowerCase(),
        lo, hi, mid: [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2) });
    }
  }
  return found;
}

/** The union box of the meshes on one side whose plain name matches. */
function bone(all, re, sg) {
  const hit = all.filter((m) => re.test(m.plain) && Math.sign(m.mid[0]) === sg);
  if (!hit.length) throw new Error(`no bone for ${re} on side ${sg}`);
  const lo = [0, 1, 2].map((i) => Math.min(...hit.map((m) => m.lo[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...hit.map((m) => m.hi[i])));
  return { lo, hi, mid: [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2) };
}

function joints(all, sg) {
  const femur = bone(all, /^femur[lr]?$/, sg);
  const tibia = bone(all, /^tibia[lr]?$/, sg);
  const talus = bone(all, /^talus[lr]?$/, sg);
  const heel = bone(all, /^calcaneus[lr]?$/, sg);
  const metatarsals = bone(all, /metatarsal_bone|metatarsal bone/, sg);
  const inner = sg > 0 ? femur.lo[0] : -femur.hi[0]; // the femoral head points to the midline
  const kneeX = sg * ((sg > 0 ? tibia.lo[0] + tibia.hi[0] : -tibia.hi[0] - tibia.lo[0]) / 2);
  return {
    hip: [sg * (inner + 0.025), femur.hi[1] - 0.025, femur.mid[2]].map(r4),
    knee: [Math.abs(kneeX) * sg, tibia.hi[1] + 0.008, tibia.mid[2]].map(r4),
    ankle: [talus.mid[0], talus.mid[1], talus.mid[2]].map(r4),
    // the ball of the foot (under the far ends of the long foot bones) and the back of the heel, both on the floor
    ball: [metatarsals.mid[0], heel.lo[1], metatarsals.hi[2] - 0.012].map(r4),
    heel: [heel.mid[0], heel.lo[1], heel.lo[2] + 0.012].map(r4),
  };
}

function rig(file) {
  const all = meshes(file);
  const j = { r: joints(all, -1), l: joints(all, 1) };
  const l5 = all.filter((m) => /^l5$/.test(m.plain));
  const lumbar = [0, r4(Math.max(...l5.map((m) => m.hi[1]))), r4((l5[0].lo[2] + l5[0].hi[2]) / 2)];
  const hipY = j.r.hip[1];
  const arm = (m) => Math.abs(m.mid[0]) > ARM_X && m.mid[1] < 1.35;
  const pieceOf = (m) => {
    const side = m.mid[0] < 0 ? 'r' : 'l';
    const p = m.plain;
    if (arm(m)) return 'torso'; // the arms and hands go with the upper body
    // leg bones by name first
    if (/^femur/.test(p)) return `thigh_${side}`;
    if (/^(tibia|fibula)[lr]?$/.test(p)) return `shank_${side}`;
    if (/phalanx.*of.*foot/.test(p)) return `toes_${side}`;
    if (/^(talus|calcaneus|navicular|cuboid)|cuneiform|metatarsal[_ ]bone/.test(p)) return `foot_${side}`;
    if (/^patella[lr]?$/.test(p)) return `thigh_${side}`;
    if (m.mid[1] >= lumbar[1]) return 'torso';
    if (m.mid[1] >= hipY - 0.045 || /^hip.?bone|^sacrum|^coccyx|gluteus/.test(p)) return 'pelvis';
    const J = j[side];
    if (m.mid[1] > J.knee[1] + 0.012) return `thigh_${side}`;
    if (m.mid[1] > J.ankle[1] + 0.012) return `shank_${side}`;
    return m.mid[2] > J.ball[2] ? `toes_${side}` : `foot_${side}`;
  };
  const segments = {};
  for (const m of all) (segments[pieceOf(m)] ??= new Set()).add(m.name);
  return { joints: j, lumbar, segments: Object.fromEntries(Object.keys(segments).sort().map((k) => [k, [...segments[k]].sort()])) };
}

const out = JSON.stringify({
  note: 'Built by scripts/build-leg-rig.mjs from the lite packs. Rigid pieces for the knee, ankle and lower-back movement pictures. Do not edit by hand.',
  male: rig('body-lite.json'), female: rig('body-lite-female.json'),
}, null, 1) + '\n';
if (process.argv.includes('--check')) {
  const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (have !== out) { console.error('leg_rig.json is out of date'); process.exit(1); }
  console.log('leg rig is up to date');
} else {
  fs.writeFileSync(OUT, out);
  for (const sex of ['male', 'female']) {
    const r = JSON.parse(out)[sex];
    console.log(sex, JSON.stringify(r.joints.r), 'lumbar', JSON.stringify(r.lumbar));
    console.log(Object.entries(r.segments).map(([k, v]) => `${k} ${v.length}`).join(', '));
  }
}
