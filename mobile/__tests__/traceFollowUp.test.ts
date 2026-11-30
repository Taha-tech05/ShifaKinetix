// The follow-up questions for traced muscles, on the real banks and maps of all 13 regions.
import { discriminatorIds, supportsOf } from '../src/narrowing/bank';
import { mapOf } from '../src/regions/maps';
import { sideOfRegion } from '../src/regions/labels';
import { REGION_KEYS } from '../src/regions/registry';
import type { RegionKey } from '../src/regions/registry';
import { traceCandidates, traceFlags } from '../src/trace/candidates';
import { followUpOrder, inseparable } from '../src/trace/followUp';
import { MAX_FOLLOW_UPS, TOO_MANY_CANDIDATES, TRACE_PRIOR } from '../src/trace/policy';
import type { Stop } from '../src/trace/state';
import { NARROWING } from '../src/narrowing/config';

const stopAt = (regionId: string, subRegionId: string, seq = 0): Stop => (
  { seq, stroke: 1, regionId, subRegionId, zoneId: null, resolution: 'sub_region' });
const wholeRegion = (key: RegionKey) => {
  const map = mapOf(key);
  const regionId = map.regions[0].id;
  return { regionId, stops: map.subRegions.map((s, i) => stopAt(regionId, s.id, i)) };
};

describe.each(REGION_KEYS)('%s', (key) => {
  const { regionId, stops } = wholeRegion(key);
  const side = sideOfRegion(regionId) ?? 'right';
  const muscles = traceCandidates(regionId, stops);
  const order = followUpOrder(key, side, muscles);

  test('a trace over the whole region gives muscles its own fixed questions speak about', () => {
    expect(muscles.length).toBeGreaterThan(1);
    const listed = new Set(discriminatorIds(key).flatMap((id) => supportsOf(id, side, key)));
    for (const m of muscles) expect(listed.has(m)).toBe(true);
    expect(muscles).toEqual([...muscles].sort()); // a set, kept in id order: no ranking
  });

  test('only questions of this bank, none twice, within the cap, the same every time', () => {
    expect(order.length).toBeLessThanOrEqual(MAX_FOLLOW_UPS);
    expect(new Set(order).size).toBe(order.length);
    for (const id of order) expect(discriminatorIds(key)).toContain(id);
    expect(followUpOrder(key, side, [...muscles].reverse())).toEqual(order);
  });

  test('no question that every traced muscle answers the same way', () => {
    for (const id of order) {
      const yes = muscles.filter((m) => supportsOf(id, side, key).includes(m)).length;
      expect(yes).toBeGreaterThan(0);
      expect(yes).toBeLessThan(muscles.length);
    }
  });

  test('the first question is the most even split', () => {
    const unevenness = (id: string) => Math.abs(2 * muscles.filter((m) => supportsOf(id, side, key).includes(m)).length - muscles.length);
    const splitting = discriminatorIds(key).filter((id) => unevenness(id) < muscles.length);
    if (order.length > 0) expect(unevenness(order[0])).toBe(Math.min(...splitting.map(unevenness)));
  });

  test('with no cap, the muscles left together are exactly those no question can tell apart', () => {
    const all = followUpOrder(key, side, muscles, 99);
    const same = (a: string, b: string) => all.every((id) => supportsOf(id, side, key).includes(a) === supportsOf(id, side, key).includes(b));
    const clusters = inseparable(key, side, muscles);
    for (const a of muscles) for (const b of muscles) {
      if (a < b) expect(same(a, b)).toBe(clusters.some((g) => g.includes(a) && g.includes(b)));
    }
  });
});

test('fewer than two muscles: nothing to split', () => {
  expect(followUpOrder('knee', 'right', [])).toEqual([]);
  expect(followUpOrder('knee', 'right', ['popliteus'])).toEqual([]);
});

test('ambiguous, unmapped and other-region stops add no muscle', () => {
  const { regionId, stops } = wholeRegion('knee');
  const extra: Stop[] = [
    { seq: 90, stroke: 2, regionId: null, subRegionId: null, zoneId: null, resolution: 'ambiguous', candidates: [{ regionId, subRegionId: stops[0].subRegionId as never }] },
    stopAt('ankle_right', mapOf('ankle').subRegions[0].id, 91),
  ];
  expect(traceCandidates(regionId, extra)).toEqual([]);
  expect(traceCandidates('not_a_region', stops)).toEqual([]);
});

test('flags: too many muscles, another region or side, and anything reaching chest, abdomen or jaw (also when unresolved)', () => {
  const { regionId, stops } = wholeRegion('knee');
  expect(traceFlags(regionId, stops, Array.from({ length: TOO_MANY_CANDIDATES }, String))).toEqual([]);
  expect(traceFlags(regionId, stops, Array.from({ length: TOO_MANY_CANDIDATES + 1 }, String))).toEqual(['too_many_candidates']);
  expect(traceFlags(regionId, [...stops, stopAt('knee_left', stops[0].subRegionId!)], [])).toEqual(['crosses_regions']);
  expect(traceFlags(regionId, [stopAt('chest', mapOf('chest').subRegions[0].id)], [])).toEqual(['crosses_regions', 'touches_chest_jaw_abdomen']);
  const unsure: Stop = { seq: 0, stroke: 1, regionId: null, subRegionId: null, zoneId: null, resolution: 'ambiguous',
    candidates: [{ regionId, subRegionId: stops[0].subRegionId as never }, { regionId: 'abdomen', subRegionId: mapOf('abdomen').subRegions[0].id }] };
  expect(traceFlags(regionId, [unsure], [])).toEqual(['touches_chest_jaw_abdomen']);
  expect(traceFlags('chest', [stopAt('chest', mapOf('chest').subRegions[0].id)], [])).toEqual(['touches_chest_jaw_abdomen']);
});

test('the trace weighs less than any tap', () => {
  expect(TRACE_PRIOR).toBeLessThan(NARROWING.priors.tappedSubRegion);
  expect(TRACE_PRIOR).toBeLessThan(NARROWING.priors.tappedStructure);
  expect(TRACE_PRIOR).toBeGreaterThan(NARROWING.priors.sameSide);
});
