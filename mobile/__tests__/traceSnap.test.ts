// Pain trace snapping: the rules of docs/trace-and-description-plan.md section 6, then a measurement on both body packs.
import { mapOf } from '../src/regions/maps';
import { REGION_KEYS } from '../src/regions/registry';
import { subRegionFromPoint } from '../src/regions/subregion';
import type { BodySex } from '../src/regions/types';
import { snapPoint, zoneFor } from '../src/trace/snap';
import type { Snapped } from '../src/trace/snap';
import { packExists, softTissueParts, surfaceSamples } from './support/traceMeasure';
import type { Sample } from './support/traceMeasure';

// A coarse grid for every run. The measurement written in docs/trace-measurement.md uses the fine one:
// TRACE_MEASURE=1 npx jest traceSnap   (several minutes)
const FINE = process.env.TRACE_MEASURE === '1';
const STEP = FINE ? 0.02 : 0.05;
const SEXES: BodySex[] = ['male', 'female'];
/** Region ids (with side) whose own map lists a mesh. */
const holders = new Map<string, Set<string>>();
for (const key of REGION_KEYS) {
  const map = mapOf(key);
  for (const region of map.regions) {
    for (const ids of Object.values(region.subRegions)) {
      for (const id of ids) {
        for (const mesh of map.structures[id]?.meshNames ?? []) holders.set(mesh, (holders.get(mesh) ?? new Set()).add(region.id));
      }
    }
  }
}

describe.each(SEXES)('the %s body', (sex) => {
  const run = packExists(sex) ? test : test.skip;
  let samples: { view: string; list: Sample[] }[] = [];
  beforeAll(() => {
    if (!packExists(sex)) return;
    const parts = softTissueParts(sex);
    samples = (['front', 'back'] as const).map((view) => ({ view, list: surfaceSamples(parts, view, STEP) }));
  }, 300_000);

  run('every snapped point obeys the rules', () => {
    for (const { list } of samples) {
      expect(list.length).toBeGreaterThan(FINE ? 500 : 100);
      for (const { point, mesh } of list) {
        const s = snapPoint(point, mesh, sex);
        const named = s.resolution === 'ambiguous' ? s.candidates! : s.regionId ? [{ regionId: s.regionId, subRegionId: s.subRegionId! }] : [];
        // a candidate's own region map lists the mesh that was hit
        for (const c of named) expect(holders.get(mesh)?.has(c.regionId)).toBe(true);
        if (s.resolution === 'ambiguous' || s.resolution === 'unmapped') {
          expect([s.regionId, s.subRegionId, s.zoneId]).toEqual([null, null, null]);
        } else {
          expect(s.candidates).toBeUndefined();
          expect(s.zoneId !== null).toBe(s.resolution === 'zone');
        }
        if (s.resolution === 'ambiguous') expect(s.candidates!.length).toBeGreaterThan(1);
      }
    }
  });

  run('the share of resolved, ambiguous and unmapped points (printed; no pass mark is agreed yet)', () => {
    for (const { view, list } of samples) {
      const count: Record<Snapped['resolution'], number> = { zone: 0, sub_region: 0, ambiguous: 0, unmapped: 0 };
      let outside = 0; // unmapped because no region's geometry covers the point at all
      const missed = new Map<string, number>(); // unmapped samples by the mesh that was hit
      for (const { point, mesh } of list) {
        const { resolution } = snapPoint(point, mesh, sex);
        count[resolution]++;
        if (resolution === 'unmapped' && !subRegionFromPoint(point, sex)) outside++;
        if (resolution === 'unmapped') missed.set(mesh, (missed.get(mesh) ?? 0) + 1);
      }
      const pct = (n: number) => `${((100 * n) / list.length).toFixed(1)}%`;
      process.stdout.write(`trace snapping, ${sex}, ${view}: ${list.length} points; one area ${pct(count.zone + count.sub_region)} `
        + `(with a zone id ${pct(count.zone)}), several ${pct(count.ambiguous)}, none ${pct(count.unmapped)} `
        + `(no region there ${pct(outside)}, muscle not in that region's map ${pct(count.unmapped - outside)})\n`);
      if (FINE) {
        const top = [...missed].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([mesh, n]) => `${mesh} ${n}`);
        process.stdout.write(`trace snapping, ${sex}, ${view}: most often unmapped: ${top.join('; ')}\n`);
      }
      expect(count.zone + count.sub_region + count.ambiguous + count.unmapped).toBe(list.length);
    }
  });
});

describe('snapping rules', () => {
  test('a mesh in no region map is unmapped, never forced into the nearest area', () => {
    expect(snapPoint({ x: -0.166, y: 1.365, z: 0.03 }, 'not_a_mesh')).toEqual({ regionId: null, subRegionId: null, zoneId: null, resolution: 'unmapped' });
  });
  test('a point far from every region is unmapped even on a mapped mesh', () => {
    const mesh = [...holders.keys()][0];
    expect(snapPoint({ x: 5, y: 5, z: 5 }, mesh).resolution).toBe('unmapped');
  });
  test('regions with no pain-zone data never get a zone id', () => {
    for (const key of REGION_KEYS.filter((k) => !['shoulder', 'knee', 'ankle', 'lumbar'].includes(k))) {
      for (const sub of mapOf(key).subRegions) expect(zoneFor(key, sub.id)).toBeNull();
    }
  });
  test('a zone id comes from the data, and only where exactly one is linked', () => {
    expect(zoneFor('knee', 'knee_front' as never)).toBe('knee.knee_front');
    expect(zoneFor('shoulder', 'front')).toBe('front_shoulder');
  });
});
