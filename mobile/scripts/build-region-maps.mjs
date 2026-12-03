// Generic region-map builder for the 12 non-shoulder regions, driven by scripts/region-defs.mjs (data, not code per region).
// The shoulder keeps its own builder (build-region-map.mjs) so shared/regions_shoulder.json stays byte-identical.
//
// Reads (read-only): assets/models/pack/body-lite.json (male) and body-lite-female.json,
//                    ../shared/pain_zones_{knee,ankle,lumbar}.json and ../shared/muscle_pain_zones.json (Zaid's zone ids and labels).
// Writes: src/regions/data/regions_<region>.json (x12), src/regions/data/geometry.json, ../docs/region-maps-report.md
// Usage (from mobile/): node scripts/build-region-maps.mjs            write the files
//                       node scripts/build-region-maps.mjs --check    fail (exit 1) if a file on disk differs from what would be written
//
// Rules of the map: it keys on the mesh and structure, NEVER on the pack layer (the two packs expose a few meshes in a different
// superficial/deep layer). The build FAILS if the male and female packs disagree on a mesh name or on a mesh's pack region.
// Everything is "draft, awaiting clinician review". Urdu and Roman Urdu labels need a native speaker's review.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GENERIC, NAMES, REGION_DEFS, REGION_ORDER, REVIEW, SIDE_WORD, SIDE_WORD_BY_REGION } from './region-defs.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK = (f) => path.join(root, 'assets', 'models', 'pack', f);
const DATA = path.join(root, 'src', 'regions', 'data');
const SHARED = path.join(root, '..', 'shared');
const REPORT = path.join(root, '..', 'docs', 'region-maps-report.md');
const CHECK = process.argv.includes('--check');

// ---- structure names (same logic as build-region-map.mjs / src/screens/model3d/meshNameUtils.ts) ----
function strip(name) {
  let n = name;
  n = n.replace(/_?Generated_Mesh_From_X3D\d+/gi, '');
  n = n.replace(/_grp\d+(?=(_[12])?$)/i, ''); // a group suffix would otherwise hide the _l / _r side
  n = n.replace(/_(Cube|Cone|Plane|Cylinder|BezierCurve|Sphere|Circle)\d+/gi, '');
  n = n.replace(/_[12]$/, '');
  n = n.replace(/_?0*\d{2,3}$/, '');
  return n;
}
function splitSide(name) {
  let m = name.match(/^(.*)_([lr])$/i);
  if (m) return { base: m[1], side: m[2].toLowerCase() === 'l' ? 'left' : 'right' };
  m = name.match(/^(.*[a-z])([lr])$/);
  if (m && m[1].length >= 3) return { base: m[1], side: m[2] === 'l' ? 'left' : 'right' };
  return { base: name, side: null };
}
const title = (s) => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
const fixTypo = (s) => s.replace(/\bUscle\b/, 'Muscle');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const json = (o) => JSON.stringify(o, null, 1) + '\n';
const r4 = (v) => Math.round(v * 10000) / 10000;

// ---- read both packs: world bounding box of every mesh (part centre + normalised bounds * half extent) ----
function readPack(file) {
  const m = JSON.parse(fs.readFileSync(PACK(file), 'utf8'));
  const rows = new Map();
  for (const p of m.parts) {
    for (const e of p.meshes) {
      const b = e.slice(5, 11);
      const lo = [0, 1, 2].map((i) => p.center[i] + b[i] * p.half[i]);
      const hi = [0, 1, 2].map((i) => p.center[i] + b[3 + i] * p.half[i]);
      rows.set(e[0], { raw: e[0], pack: p.region, layer: p.layer, lo, hi });
    }
  }
  return rows;
}
const male = readPack('body-lite.json');
const female = readPack('body-lite-female.json');
const problems = [];
for (const k of male.keys()) if (!female.has(k)) problems.push(`mesh only in the male pack: ${k}`);
for (const k of female.keys()) if (!male.has(k)) problems.push(`mesh only in the female pack: ${k}`);
for (const [k, a] of male) { const b = female.get(k); if (b && a.pack !== b.pack) problems.push(`pack region differs: ${k} (${a.pack} / ${b.pack})`); }

// ---- structures (one per label, shared by both sexes) ----
const structures = new Map();
for (const [raw, a] of male) {
  const { base, side } = splitSide(strip(raw));
  const name = fixTypo(title(base));
  const label = side ? `${name} (${side === 'left' ? 'Left' : 'Right'})` : name;
  if (!structures.has(label)) structures.set(label, { id: slug(label), label, name, lower: name.toLowerCase(), side, meshNames: [], packs: new Set(), layersM: new Set(), layersF: new Set() });
  const s = structures.get(label);
  s.meshNames.push(raw); s.packs.add(a.pack); s.layersM.add(a.layer); s.layersF.add(female.get(raw)?.layer ?? a.layer);
}
const kindOf = (layers) => (layers.size === 1 && layers.has('bone') ? 'bone' : 'muscle');
for (const s of structures.values()) {
  s.kind = kindOf(s.layersM);
  if (kindOf(s.layersF) !== s.kind) problems.push(`bone/muscle kind differs between the packs: ${s.label}`);
}
if (problems.length) { console.error('MALE/FEMALE PACK MISMATCH\n' + problems.join('\n')); process.exit(1); }

// ---- Zaid's zone ids, labels and muscle -> zone lists ----
const readShared = (f) => JSON.parse(fs.readFileSync(path.join(SHARED, f), 'utf8'));
const zoneData = readShared('muscle_pain_zones.json');
const NON_SPATIAL = (id) => id === 'spreads' || id === 'elsewhere' || id.startsWith('slr_');

function zoneRules(def) {
  if (!def.zoneFile) return { labels: {}, rules: [] };
  const zones = readShared(def.zoneFile).zones;
  const labels = {};
  for (const z of zones) { const id = z.id.slice(def.zonePrefix.length); if (!NON_SPATIAL(id)) labels[id] = z.labels; }
  const muscles = zoneData.regions[def.muscleKey].muscles;
  const rules = [];
  for (const [muscle, zs] of Object.entries(muscles)) {
    const words = muscle === 'psoas_major' ? 'psoas' : muscle.replace(/_/g, ' ');
    const sub = zs.map((z) => z.slice(def.zonePrefix.length)).filter((id) => !NON_SPATIAL(id));
    rules.push([`zone:${muscle}`, new RegExp(`(^|\\b)${words}\\b`), sub]);
  }
  return { labels, rules };
}

// ---- build each region ----
const out = {}; // key -> { map, geometry, stats }
for (const key of REGION_ORDER) {
  const def = REGION_DEFS[key];
  const { labels: zoneLabels, rules: zRules } = zoneRules(def);
  const allowed = new Set(def.subRegionIds);
  const rules = [...def.rules, ...zRules];
  for (const [id, , subs] of rules) for (const s of subs) if (s !== '@side' && !allowed.has(s)) throw new Error(`${key}: rule ${id} uses unknown sub-region ${s}`);
  const subLabels = (id) => zoneLabels[id] ?? GENERIC[id] ?? (() => { throw new Error(`${key}: no label for sub-region ${id}`); })();

  const members = [...structures.values()].filter((s) => {
    const inPack = [...s.packs].some((p) => def.packRegions.includes(p));
    const viaExtra = def.extra ? def.extra.test(s.lower) : false;
    return (inPack || viaExtra) && !(def.exclude && def.exclude.test(s.lower));
  }).sort((a, b) => a.label.localeCompare(b.label));

  const items = {};
  const noSub = [];
  const byRegion = {};
  const regionIds = def.sided ? ['right', 'left'].map((sd) => `${key}_${sd}`) : [key];
  for (const rid of regionIds) { byRegion[rid] = {}; for (const id of def.subRegionIds) byRegion[rid][id] = []; }
  for (const s of members) {
    const hits = rules.filter(([, re]) => re.test(s.lower));
    const subs = new Set();
    for (const [, , list] of hits) for (const sub of list) {
      if (sub === '@side') (s.side ? [s.side] : ['left', 'right']).forEach((x) => subs.add(x));
      else subs.add(sub);
    }
    const subList = [...subs].filter((x) => allowed.has(x));
    items[s.id] = {
      label: s.label, name: s.name, side: s.side, kind: s.kind, subRegions: subList, rules: hits.map(([id]) => id), meshNames: s.meshNames,
      source: hits.length ? `name rule ${hits.map(([id]) => id).join(', ')}: anatomical location from the structure name (textbook), not from geometry` : 'no name rule matched; listed so it is not dropped',
      review: REVIEW,
    };
    if (!subList.length) { noSub.push({ id: s.id, label: s.label, kind: s.kind, packRegions: [...s.packs].sort(), meshCount: s.meshNames.length }); continue; }
    for (const rid of regionIds) {
      const sd = def.sided ? rid.slice(key.length + 1) : null;
      if (def.sided && s.side && s.side !== sd) continue;
      for (const sub of subList) byRegion[rid][sub].push(s.id);
    }
  }

  const map = {
    label: REVIEW,
    note: `Built by mobile/scripts/build-region-maps.mjs from scripts/region-defs.mjs with name rules only (no geometry). Keys on mesh and structure, never on the pack layer. A structure can belong to several sub-regions. Structures with no sub-region are in "unmapped", never dropped. Urdu and Roman Urdu labels need a native speaker's review.${def.zoneFile ? ` Sub-region ids are the zone ids of shared/${def.zoneFile} (without the "${def.zonePrefix}" prefix).` : ''}`,
    source: 'name rules in mobile/scripts/region-defs.mjs; Z-Anatomy "Myology" structure names (see docs/3d-model.md)',
    generatedFrom: 'mobile/assets/models/pack/body-lite.json and body-lite-female.json (the build fails if they disagree)',
    region: key,
    sided: def.sided,
    packRegions: def.packRegions,
    subRegions: def.subRegionIds.map((id) => ({ id, labels: subLabels(id), review: REVIEW, urduNeedsNativeReview: true })),
    regions: regionIds.map((rid) => {
      const sd = def.sided ? rid.slice(key.length + 1) : null;
      const n = NAMES[key];
      const lab = (lang) => (sd ? `${(SIDE_WORD_BY_REGION[key] ?? SIDE_WORD)[sd][lang]} ${n[lang]}` : n[lang].replace(/^./, (c) => c.toUpperCase()));
      return { id: rid, side: sd, labels: { en: lab('en'), ur: sd ? lab('ur') : n.ur, roman: lab('roman') }, subRegions: byRegion[rid], review: REVIEW, urduNeedsNativeReview: true };
    }),
    structures: items,
    unmapped: noSub,
  };

  // ---- geometry: anchors measured per sex from the right-side (or unsided) meshes ----
  const anchorFor = (rows) => {
    const a = def.anchor;
    const picked = [...structures.values()].filter((s) => {
      if (def.sided && s.side !== 'right') return false;
      const sel = a.sel ? a.sel.test(s.lower) : true;
      const packOk = a.pack ? s.packs.has(a.pack) : true;
      const layerOk = a.layer ? s.kind === a.layer : true;
      const kept = !(def.exclude && def.exclude.test(s.lower)); // a structure kept out of the region must not move its anchor either
      return sel && packOk && layerOk && kept;
    });
    if (!picked.length) throw new Error(`${key}: anchor matched no structure`);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const s of picked) for (const m of s.meshNames) { const r = rows.get(m); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], r.lo[i]); hi[i] = Math.max(hi[i], r.hi[i]); } }
    return { x: r4(lo[0] + a.x * (hi[0] - lo[0]) + a.off[0]), y: r4(lo[1] + a.y * (hi[1] - lo[1]) + a.off[1]), z: r4(lo[2] + a.z * (hi[2] - lo[2]) + a.off[2]) };
  };
  const anchor = { male: anchorFor(male), female: anchorFor(female) };
  if (!def.sided) { anchor.male.x = 0; anchor.female.x = 0; } // midline: the anchor sits on the body's centre line
  const camera = {};
  for (const sex of ['male', 'female']) {
    const p = anchor[sex];
    camera[sex] = { position: [r4(p.x + def.camera.offset[0]), r4(p.y + def.camera.offset[1]), r4(p.z + def.camera.offset[2])], target: [p.x, p.y, p.z], fov: def.camera.fov, zoom: def.camera.zoom };
  }
  const geometry = {
    sided: def.sided, anchor, radius: def.radius, boxes: def.boxes, camera, review: REVIEW,
    source: 'anchor: bounding box of the named pack meshes, measured per sex (scripts/region-defs.mjs); radius, boxes and camera offsets: software policy / to confirm',
  };
  out[key] = { map, geometry, noSub, members: members.length };
}

// ---- files ----
const files = new Map();
for (const key of REGION_ORDER) files.set(path.join(DATA, `regions_${key}.json`), json(out[key].map));
files.set(path.join(DATA, 'geometry.json'), json({
  label: REVIEW,
  note: 'Joint anchors, search radii, sub-region boxes and camera presets of the 12 non-shoulder regions. Built by mobile/scripts/build-region-maps.mjs. The shoulder uses the older constants in src/regions/subregion.ts (kept byte-identical). Boxes are [u, v, w] ranges in metres relative to the anchor: u outward (sided) or the patient\'s left (midline), v up, w towards the front; null is open. Draft; software policy / to confirm.',
  regions: Object.fromEntries(REGION_ORDER.map((k) => [k, out[k].geometry])),
}));

const lines = ['# Region maps report (12 non-shoulder regions)', '', `Status: ${REVIEW}. Generated by \`mobile/scripts/build-region-maps.mjs\`. Do not edit by hand.`, ''];
lines.push('The male and female packs have the same 1610 meshes in the same pack regions (the build fails otherwise). Maps key on structure, never on layer.', '');
lines.push('| Region | Sided | Structures | With a sub-region | No sub-region | Anchor male (x, y, z) | Anchor female (x, y, z) |', '|---|---|---|---|---|---|---|');
for (const k of REGION_ORDER) {
  const o = out[k]; const a = o.geometry.anchor; const f = (p) => `${p.x}, ${p.y}, ${p.z}`;
  lines.push(`| ${k} | ${o.map.sided ? 'yes' : 'no (midline)'} | ${o.members} | ${o.members - o.noSub.length} | ${o.noSub.length} | ${f(a.male)} | ${f(a.female)} |`);
}
for (const k of REGION_ORDER) {
  const o = out[k];
  lines.push('', `## ${k}`, '', `Sub-regions: ${o.map.subRegions.map((s) => s.id).join(', ')}.`, '');
  if (o.noSub.length) {
    lines.push('Structures in the pack region(s) with no sub-region rule (kept in the map under "unmapped"):', '');
    for (const u of o.noSub.slice(0, 60)) lines.push(`- ${u.label} (${u.kind}, ${u.packRegions.join(', ')})`);
    if (o.noSub.length > 60) lines.push(`- ... and ${o.noSub.length - 60} more (see \`unmapped\` in the JSON)`);
  } else lines.push('Every structure has a sub-region.');
}
lines.push('', '## Pack regions with no registry key', '', 'These pack regions are not the main body of any registry region: `upper_arm`, `upper_back`, `hand_fingers`, `unmapped` (191 meshes: face, eye, some ligaments) and most of `thigh_quad_hamstring` (only the muscles named by the knee, hip and lumbar rules are used).', '');
files.set(REPORT, lines.join('\n'));

let drift = 0;
for (const [file, text] of files) {
  if (CHECK) {
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    // a Windows checkout may hold CRLF, the builder writes LF
    if (cur === null || cur.split('\r\n').join('\n') !== text) { drift++; console.error(`DIFFERS: ${path.relative(root, file)}`); }
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
}
if (CHECK) { if (drift) { console.error('Run: node scripts/build-region-maps.mjs'); process.exit(1); } console.log('region maps are up to date'); }
else for (const k of REGION_ORDER) console.log(`${k}: ${out[k].members} structures, ${out[k].noSub.length} without a sub-region`);
