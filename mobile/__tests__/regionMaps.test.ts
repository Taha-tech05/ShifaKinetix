import { onlyEnabled } from './support/regions';
// Region maps and geometry for all 13 regions, both body models. Draft, awaiting clinician review.
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { setLanguage } from '../src/i18n';
import { geometryKeys, geometryOf } from '../src/regions/geometry';
import { regionLabel, sideOfRegion } from '../src/regions/labels';
import { mapOf } from '../src/regions/maps';
import { structuresIn } from '../src/regions/regionMap';
import { REGIONS, REGION_KEYS, regionKeyOf } from '../src/regions/registry';
import { anchorFor, approximatePointFor, subRegionFromPoint } from '../src/regions/subregion';
import type { BodySex } from '../src/regions/types';
import { presetForBody, regionCameraPreset } from '../src/components/body3d/cameraRig';
import shoulderGrid from './fixtures/shoulderPick.json';
import { hasPack, loadMeshes } from './support/clearance';

const ROOT = path.join(__dirname, '..', '..');
const MOBILE = path.join(__dirname, '..');
const sexes: BodySex[] = ['male', 'female'];
const readJson = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const NON_SPATIAL = (id: string) => id === 'spreads' || id === 'elsewhere' || id.startsWith('slr_');
afterAll(() => setLanguage('en'));

const regionIdsOf = (key: (typeof REGION_KEYS)[number]) => (REGIONS[key].sided ? [`${key}_right`, `${key}_left`] : [key]);

describe.each(REGION_KEYS)('%s: map', (key) => {
  const map = mapOf(key);

  it('has region ids that follow the registry (paired with a side, midline without)', () => {
    expect(map.regions.map((r) => r.id)).toEqual(regionIdsOf(key));
    for (const r of map.regions) {
      expect(regionKeyOf(r.id)).toBe(key);
      expect(r.side).toBe(REGIONS[key].sided ? r.id.split('_').pop() : null);
    }
  });

  it('has labels in en, ur and roman for the region and every sub-region (ur is not a copy of the English)', () => {
    for (const r of map.regions) for (const l of ['en', 'ur', 'roman'] as const) expect(r.labels[l].length).toBeGreaterThan(0);
    for (const s of map.subRegions) {
      for (const l of ['en', 'ur', 'roman'] as const) expect(s.labels[l].length).toBeGreaterThan(0);
      expect(s.labels.ur).not.toBe(s.labels.en);
    }
  });

  it('has structures, every sub-region list points at real structures, and nothing is dropped silently', () => {
    expect(Object.keys(map.structures).length).toBeGreaterThan(0);
    const subIds = new Set(map.subRegions.map((s) => s.id));
    for (const r of map.regions) {
      expect(Object.keys(r.subRegions).sort()).toEqual([...subIds].sort());
      for (const ids of Object.values(r.subRegions)) for (const id of ids) expect(map.structures[id]).toBeDefined();
    }
    // the 12 new maps keep an unmapped structure in `structures` too (the shoulder file lists them apart, as it always did)
    if (key !== 'shoulder') for (const u of map.unmapped) expect(map.structures[u.id]).toBeDefined();
  });

  it('is labelled draft', () => {
    expect(map.label).toBe('draft, awaiting clinician review');
  });
});

describe.each(geometryKeys())('%s: geometry', (key) => {
  const g = geometryOf(key);
  const map = mapOf(key);

  it('has an anchor, radius and camera for both bodies, and the female body sits lower', () => {
    expect(g.radius).toBeGreaterThan(0);
    for (const sex of sexes) {
      const a = anchorFor(key, REGIONS[key].sided ? 'right' : null, sex);
      for (const v of [a.x, a.y, a.z]) expect(Number.isFinite(v)).toBe(true);
      const cam = regionCameraPreset(key, 'right', sex)!;
      expect(cam.target).toEqual([a.x, a.y, a.z]);
    }
    expect(g.anchor.female.y).toBeLessThan(g.anchor.male.y);
  });

  it('has a box for every sub-region of the map, and no box for an id the map does not have', () => {
    const ids = new Set(map.subRegions.map((s) => s.id));
    expect(new Set(g.boxes.map((b) => b[0]))).toEqual(ids);
  });

  it('the left anchor is the mirror image of the right one (sided) and the midline anchor is on the centre line', () => {
    for (const sex of sexes) {
      if (g.sided) {
        const r = anchorFor(key, 'right', sex);
        const l = anchorFor(key, 'left', sex);
        expect(l.x).toBeCloseTo(-r.x, 6);
        expect(l.y).toBe(r.y);
        expect(l.z).toBe(r.z);
        expect(r.x).toBeLessThan(0);
      } else expect(anchorFor(key, null, sex).x).toBe(0);
    }
  });

  it('sex equivalence: every sub-region point resolves to the same region id for both bodies, on every side', () => {
    for (const rid of regionIdsOf(key)) {
      for (const sub of map.subRegions) {
        const res = sexes.map((sex) => {
          const p = approximatePointFor(rid, sub.id, sex);
          expect(p).not.toBeNull();
          return subRegionFromPoint(p!, sex, [key]);
        });
        expect(res[0]).not.toBeNull();
        expect(res[1]?.regionId).toBe(res[0]!.regionId); // regions only: the sub-region may differ by a few millimetres between bodies
        expect(res[0]!.regionId).toBe(rid);
        expect(res[0]!.side).toBe(sideOfRegion(rid));
      }
    }
  });

  it('most sub-regions can be reached from a tap at the centre of their own box', () => {
    const reached = new Set<string>();
    for (const sub of map.subRegions) {
      const p = approximatePointFor(regionIdsOf(key)[0], sub.id, 'male')!;
      const hit = subRegionFromPoint(p, 'male', [key]);
      if (hit) reached.add(hit.subRegionId);
    }
    expect(reached.size).toBeGreaterThanOrEqual(Math.ceil(map.subRegions.length * 0.6));
  });

  it('a point far from the anchor is not this region, and a disabled region is not picked by default', () => {
    for (const sex of sexes) {
      expect(subRegionFromPoint({ x: 3, y: 5, z: 3 }, sex, [key])).toBeNull();
      const p = approximatePointFor(regionIdsOf(key)[0], map.subRegions[0].id, sex)!;
      expect(subRegionFromPoint(p, sex)?.regionId ?? null).not.toBe(regionIdsOf(key)[0]); // default scope = enabled regions = the shoulder only
    }
  });

  it('structuresIn works for the region and returns nothing for an unknown region id or a sub-region it does not have', () => {
    const rid = regionIdsOf(key)[0];
    const total = map.subRegions.flatMap((s) => structuresIn(rid, s.id));
    expect(total.length).toBeGreaterThan(0);
    expect(structuresIn(rid, 'no_such_sub')).toEqual([]);
    expect(structuresIn('typo_left', map.subRegions[0].id)).toEqual([]);
  });
});

onlyEnabled('shoulder'); // these cases check picking with every other region switched off

describe('labels and sides (generic, fail closed)', () => {
  it.each(['en', 'ur', 'roman'] as const)('regionLabel names every region and sub-region in %s', (lang) => {
    setLanguage(lang);
    for (const key of REGION_KEYS) {
      for (const rid of regionIdsOf(key)) {
        for (const sub of mapOf(key).subRegions) {
          const label = regionLabel(rid, sub.id);
          expect(typeof label).toBe('string');
          expect(label!.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('unknown or malformed ids give null, never a shoulder label or a guessed side', () => {
    setLanguage('en');
    for (const id of ['', 'typo', 'neck_left', 'knee', 'shoulder', 'lumbar_right', '__proto__', 'constructor']) {
      expect(regionLabel(id, 'front')).toBeNull();
      expect(sideOfRegion(id)).toBeNull();
    }
    expect(regionLabel('knee_left', 'no_such_sub')).toBeNull();
    expect(regionLabel('shoulder_left', 'no_such_sub')).toBeNull();
    expect(sideOfRegion(null)).toBeNull();
    expect(sideOfRegion(undefined)).toBeNull();
  });

  it('side of every region id: paired regions have one, midline regions do not', () => {
    for (const key of REGION_KEYS) for (const rid of regionIdsOf(key)) expect(sideOfRegion(rid)).toBe(REGIONS[key].sided ? rid.split('_').pop() : null);
  });

  it('the shoulder reads exactly as before', () => {
    setLanguage('en');
    expect(regionLabel('shoulder_right', 'top')).toBe('Right shoulder, top');
    expect(sideOfRegion('shoulder_left')).toBe('left');
  });
});

describe('the shoulder is unchanged', () => {
  it('subRegionFromPoint gives the same answer as before the generalisation on a grid of 4998 points (both bodies)', () => {
    const rows = shoulderGrid as unknown as [number, number, number, 0 | 1, string | null][];
    expect(rows.length).toBe(4998);
    for (const [x, y, z, s, expected] of rows) {
      const r = subRegionFromPoint({ x, y, z }, s === 0 ? 'male' : 'female');
      expect(r ? `${r.regionId}|${r.subRegionId}` : null).toBe(expected);
    }
  });

  it('shared/regions_shoulder.json is pinned (the shoulder builder must keep producing it byte for byte)', () => {
    // line endings are normalised: a Windows checkout may hold CRLF, the builder writes LF
    const text = fs.readFileSync(path.join(ROOT, 'shared', 'regions_shoulder.json'), 'utf8').split('\r\n').join('\n');
    const sha = crypto.createHash('sha256').update(text).digest('hex');
    expect(sha).toBe(SHOULDER_MAP_SHA);
  });

  it('the shoulder camera shift is the difference of the shoulder joints, as before', () => {
    const p = { position: [-0.8, 1.5, 1.9] as [number, number, number], target: [-0.2, 1.4, 0] as [number, number, number], fov: 45, zoom: 1 };
    const f = presetForBody(p, 'right', 'female');
    expect(f.target[1] - p.target[1]).toBeCloseTo(1.263 - 1.365, 6);
    expect(presetForBody(p, 'right', 'male')).toEqual(p);
  });
});

describe('camera per region and body', () => {
  it('a region preset moves down with the female body by that region\'s own anchor difference (not the shoulder\'s)', () => {
    const p = { position: [-0.5, 0.6, 1.3] as [number, number, number], target: [-0.08, 0.44, 0] as [number, number, number], fov: 45, zoom: 1 };
    const expected = anchorFor('knee', 'right', 'female').y - anchorFor('knee', 'right', 'male').y;
    const f = presetForBody(p, 'right', 'female', 'knee');
    expect(f.target[1] - p.target[1]).toBeCloseTo(expected, 6);
    expect(Math.abs(expected - (1.263 - 1.365))).toBeGreaterThan(0.005);
  });
  it('no region preset for the shoulder (its presets are in movements_shoulder.json)', () => {
    expect(regionCameraPreset('shoulder', 'right', 'male')).toBeNull();
  });
});

describe('the models: pack meshes and regions', () => {
  type Pack = { parts: { region: string; meshes: [string][] }[] };
  const packs = ['body-lite.json', 'body-lite-female.json'].map((f) => readJson(path.join(MOBILE, 'assets', 'models', 'pack', f)) as Pack);
  const toMap = (pk: Pack) => new Map(pk.parts.flatMap((p) => p.meshes.map((m) => [m[0], p.region] as const)));
  const [male, female] = packs.map(toMap);

  it('male and female muscle ids resolve to the same pack regions (same meshes, same region, no exceptions)', () => {
    expect([...male.keys()].sort()).toEqual([...female.keys()].sort());
    for (const [name, region] of male) expect(female.get(name)).toBe(region);
  });

  it('every mesh of every region map exists in both packs, and one structure id is the same meshes in every map', () => {
    const seen = new Map<string, string>();
    for (const key of REGION_KEYS) {
      for (const [id, s] of Object.entries(mapOf(key).structures)) {
        for (const m of s.meshNames) {
          expect(male.has(m)).toBe(true);
          expect(female.has(m)).toBe(true);
        }
        const sig = [...s.meshNames].sort().join('|');
        expect(seen.get(id) ?? sig).toBe(sig);
        seen.set(id, sig);
      }
    }
  });

  it('mapping table pack region -> registry keys: every pack region is used by a map or is listed as having none', () => {
    const NO_KEY = ['hand_fingers', 'unmapped', 'upper_arm', 'upper_back', 'thigh_quad_hamstring'];
    const used = new Set<string>(['shoulder']);
    for (const key of REGION_KEYS) for (const p of (mapOf(key) as { packRegions?: string[] }).packRegions ?? []) used.add(p);
    for (const p of new Set(male.values())) expect(used.has(p) || NO_KEY.includes(p)).toBe(true);
  });

  it('counts the meshes that no region map holds (pinned, so a change is noticed)', () => {
    const inMap = new Set<string>();
    for (const key of REGION_KEYS) for (const s of Object.values(mapOf(key).structures)) for (const m of s.meshNames) inMap.add(m);
    const without = [...male.keys()].filter((m) => !inMap.has(m));
    expect(without.length).toBe(MESHES_WITHOUT_A_REGION);
    expect(without.length).toBeLessThan(male.size);
  });
});

describe('the knee, ankle and lower-back content lines up with the maps', () => {
  const shared = (f: string) => readJson(path.join(ROOT, 'shared', f));
  it.each(['knee', 'ankle', 'lumbar'] as const)('%s: every structure a movement suggests is in the map, and the zone ids are the sub-region ids', (key) => {
    const map = mapOf(key);
    const narrowing = shared(`narrowing_${key}.json`);
    for (const m of narrowing.movements) for (const id of m.suggestsStructures ?? []) expect(map.structures[id]).toBeDefined();
    const subs = new Set(map.subRegions.map((s) => s.id));
    const zones: string[] = shared(`pain_zones_${key}.json`).zones.map((z: { id: string }) => z.id.slice(key.length + 1)).filter((id: string) => !NON_SPATIAL(id));
    for (const id of zones) expect(subs.has(id)).toBe(true);
    for (const id of subs) expect(zones).toContain(id);
  });
});

describe('every muscle the narrowing files name can be found on the body', () => {
  it('each structure id of every shared/narrowing_<region>.json muscle (both sides) is in a region map', () => {
    const inAnyMap = new Set(REGION_KEYS.flatMap((key) => Object.keys(mapOf(key).structures)));
    const missing: string[] = [];
    let checked = 0;
    for (const key of REGION_KEYS.filter((k) => k !== 'shoulder')) {
      const muscles: { structureIds: { right: string[]; left: string[] } }[] = readJson(path.join(ROOT, 'shared', `narrowing_${key}.json`)).muscles;
      for (const m of muscles) {
        for (const id of [...m.structureIds.right, ...m.structureIds.left]) {
          checked++;
          if (!inAnyMap.has(id)) missing.push(`${key}: ${id}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  it('no structure id keeps a model group suffix, which would hide its left or right side', () => {
    for (const key of REGION_KEYS) expect(Object.keys(mapOf(key).structures).filter((id) => /_grp\d/.test(id))).toEqual([]);
  });
});

describe('the abdomen sits on the abdominal muscles', () => {
  const meshes = hasPack ? loadMeshes() : [];

  it('its centre is within the height of the rectus abdominis (meshes the pack mislabels must not move it)', () => {
    const ys = meshes.filter((m) => /^rectus_abdominis/i.test(m.name)).flatMap((m) => Array.from(m.pts).filter((_, i) => i % 3 === 1));
    expect(ys.length).toBeGreaterThan(0);
    const y = geometryOf('abdomen').anchor.male.y;
    expect(y).toBeGreaterThan(ys.reduce((a, b) => Math.min(a, b)));
    expect(y).toBeLessThan(ys.reduce((a, b) => Math.max(a, b)));
  });

  it('holds no eye muscle and no forearm ligament', () => {
    expect(Object.keys(mapOf('abdomen').structures).filter((id) => /superior_oblique|inferior_oblique|oblique_cord/.test(id))).toEqual([]);
  });

  it('most taps on the front surface of the abdominal muscles resolve to the abdomen, not the lower back (male pack)', () => {
    // the frontmost model point in each 2 cm cell of the front of the trunk: what a finger can touch
    const front = new Map<string, { x: number; y: number; z: number; name: string }>();
    for (const m of meshes) {
      for (let i = 0; i < m.pts.length; i += 3) {
        const [x, y, z] = [m.pts[i], m.pts[i + 1], m.pts[i + 2]];
        if (y < 0.7 || y > 1.5 || Math.abs(x) > 0.17) continue;
        const cell = `${Math.round(x / 0.02)},${Math.round(y / 0.02)}`;
        const best = front.get(cell);
        if (!best || z > best.z) front.set(cell, { x, y, z, name: m.name });
      }
    }
    const taps = [...front.values()].filter((p) => /^(rectus_abdominis|external_abdominal_oblique|linea_alba)/i.test(p.name));
    expect(taps.length).toBeGreaterThan(100);
    const hits = taps.filter((p) => subRegionFromPoint(p, 'male', REGION_KEYS)?.regionId === 'abdomen').length; // every region competes, as in the app
    expect(hits / taps.length).toBeGreaterThan(0.7); // 13% with the radius at 0.3
  });
});

describe('no map holds a mesh that is far outside its region', () => {
  // From the pack manifests (a bounding box per mesh), so it needs no model binary. All limits are software policy / to confirm.
  type Box = { lo: number[]; hi: number[] };
  const boxesOf = (file: string) => {
    const pk = readJson(path.join(MOBILE, 'assets', 'models', 'pack', file)) as { parts: { center: number[]; half: number[]; meshes: (string | number)[][] }[] };
    return new Map<string, Box>(pk.parts.flatMap((p) => p.meshes.map((e) => {
      const end = (from: number) => [0, 1, 2].map((i) => p.center[i] + (e[from + i] as number) * p.half[i]);
      return [e[0] as string, { lo: end(5), hi: end(8) }] as const;
    })));
  };
  const packBoxes = { male: boxesOf('body-lite.json'), female: boxesOf('body-lite-female.json') };

  /** Distance from the region's anchor to the nearest point of the mesh's box (the structure's own side, or the nearer one). */
  const reach = (key: ReturnType<typeof geometryKeys>[number], structureSide: string | null, box: Box, sex: BodySex) => {
    const sides = !geometryOf(key).sided ? [null] : structureSide ? [structureSide as 'left' | 'right'] : (['left', 'right'] as const);
    return Math.min(...sides.map((side) => {
      const a = anchorFor(key, side, sex);
      return Math.hypot(...[a.x, a.y, a.z].map((v, i) => Math.max(box.lo[i] - v, 0, v - box.hi[i])));
    }));
  };

  // Looked at one by one and kept: the nearest part of the mesh is beyond the radius, but the structure belongs to the region by name.
  // The number is the most it may reach (metres). For Zaid's review: draft, awaiting clinician review.
  const KEPT: Record<string, number> = {
    // the lower end of the lower leg, below a calf anchor that sits high up on the gastrocnemius
    'calf:calcaneofibular_ligament': 0.3,
    'calf:transverse_tibiofibular_ligament': 0.3,
    'calf:anterior_tibiofibular_ligament': 0.3,
    'calf:fibularis_brevis': 0.3,
    'calf:fibularis_tertius': 0.3,
    'calf:tibialis_posterior_muscle': 0.3,
    // at the hip end of the outer thigh; the knee map takes it for the "outer_thigh" zone
    'knee:tensor_fasciae_latae': 0.5,
    // ONE structure whose meshes run the whole length of the spine; the map cannot take the lower-back ones alone
    'lumbar:nucleus_pulposus': 0.48,
  };

  it('every mapped mesh comes within its region radius of the anchor, on both bodies, except the ones listed by name', () => {
    const far: string[] = [];
    const used = new Set<string>();
    let checked = 0;
    for (const key of geometryKeys()) {
      for (const [id, s] of Object.entries(mapOf(key).structures)) {
        for (const sex of sexes) {
          for (const mesh of s.meshNames) {
            const d = reach(key, s.side ?? null, packBoxes[sex].get(mesh)!, sex);
            checked++;
            if (d <= geometryOf(key).radius) continue;
            const name = `${key}:${id.replace(/_(left|right)$/, '')}`;
            if (d <= (KEPT[name] ?? 0)) used.add(name);
            else far.push(`${key}: ${id} (${sex}) ${d.toFixed(2)} m, radius ${geometryOf(key).radius}`);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect([...new Set(far)]).toEqual([]);
    expect([...used].sort()).toEqual(Object.keys(KEPT).sort()); // a listed exception that is no longer needed must be removed
  });

  // The radius alone does not catch an arm mesh in the hip map: the arm hangs beside the hip. No leg or trunk mesh that
  // lies below chest height comes out as far as the arm does (the widest leg mesh stays within 0.14 m of the centre line).
  const HANGING_ARM = { insideEdgeFromCentre: 0.16, below: 1.2 };
  it('no leg or trunk map holds a mesh that lies out where the arm hangs', () => {
    const onTheArm: string[] = [];
    for (const key of ['hip', 'knee', 'ankle', 'calf', 'lumbar', 'abdomen', 'chest'] as const) {
      for (const [id, s] of Object.entries(mapOf(key).structures)) {
        for (const sex of sexes) {
          for (const mesh of s.meshNames) {
            const { lo, hi } = packBoxes[sex].get(mesh)!;
            const insideEdge = lo[0] > 0 ? lo[0] : hi[0] < 0 ? -hi[0] : 0;
            if (hi[1] < HANGING_ARM.below && insideEdge > HANGING_ARM.insideEdgeFromCentre) onTheArm.push(`${key}: ${id}`);
          }
        }
      }
    }
    expect([...new Set(onTheArm)]).toEqual([]);
  });

  it('a muscle moved out of a wrong map is still in the right one', () => {
    for (const side of ['left', 'right']) {
      expect(mapOf('wrist').structures[`abductor_digiti_minimi_${side}`].subRegions).toEqual(['inner']); // a hand muscle (narrowing_wrist: little finger side)
      for (const id of ['flexor_digitorum_longus', 'extensor_digitorum_longus']) {
        for (const key of ['calf', 'ankle'] as const) expect(mapOf(key).structures[`${id}_${side}`]).toBeDefined();
      }
      expect(mapOf('ankle').structures[`flexor_digitorum_brevis_${side}`].subRegions).toEqual(['sole_of_foot']);
      expect(mapOf('ankle').structures[`extensor_digitorum_brevis_${side}`].subRegions).toEqual(['top_of_foot']);
    }
  });

  // #97 review follow-up: shared/narrowing_forearm.json places these two at "outer_back", so tapping either area must find them
  it('the radial wrist extensors are in both the back and the outer forearm, as the narrowing file places them', () => {
    for (const side of ['left', 'right']) {
      for (const id of ['extensor_carpi_radialis_longus', 'extensor_carpi_radialis_brevis']) {
        expect([...mapOf('forearm').structures[`${id}_${side}`].subRegions].sort()).toEqual(['back', 'outer']);
      }
    }
  });
});

describe('the build is reproducible', () => {
  it('node scripts/build-region-maps.mjs --check finds no difference (files on disk equal what the script writes)', () => {
    execFileSync(process.execPath, ['scripts/build-region-maps.mjs', '--check'], { cwd: MOBILE, stdio: 'pipe' });
  });
});

describe('no hard-coded shoulder in generic screens', () => {
  const dirs = ['src/app', 'src/ui', 'src/store', 'src/flow', 'src/chat'];
  const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'fixtures') walk(p);
      } else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
    }
  };
  dirs.forEach((d) => walk(path.join(MOBILE, d)));

  it('scans a sensible number of files', () => expect(files.length).toBeGreaterThan(40));
  it('no generic screen imports regions/shoulder or names the shoulder in a string', () => {
    const bad: string[] = [];
    for (const f of files) {
      const hits = stripComments(fs.readFileSync(f, 'utf8')).match(/['"`][^'"`\n]*shoulder[^'"`\n]*['"`]/gi) ?? [];
      if (hits.length) bad.push(`${path.relative(MOBILE, f)}: ${hits.slice(0, 3).join(' ')}`);
    }
    expect(bad).toEqual([]);
  });
});

const SHOULDER_MAP_SHA = 'ffda2212b83fff040201f29baee422769c811094bb81ffdb2d4373d1058b5f37';
/** Meshes (of 1610) that no region map holds: face and eye parts, hand and finger muscles, most of the upper back and upper arm, and the mislabelled arm "adductor pollicis longus" and the collar-bone "trapezoid ligament" (TA-2). See docs/region-maps-report.md. */
const MESHES_WITHOUT_A_REGION = 377; // 384 before the platysma and the scalp and neck sheets were mapped (2026-11-29)
