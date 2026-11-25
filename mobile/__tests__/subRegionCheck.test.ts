// Item B of docs/review/region-wiring-change-request.md: a saved intake is resumed only if its sub-region is in ITS region's map.
import { isKnownSubRegion } from '../src/gate/region';
import { mapOf } from '../src/regions/maps';
import { REGION_KEYS, REGIONS, regionIdFor } from '../src/regions/registry';
import { SUB_REGIONS } from '../src/regions/subregion';

const idOf = (key: (typeof REGION_KEYS)[number]) => (REGIONS[key].sided ? regionIdFor(key, 'left') : key);
const subIds = (key: (typeof REGION_KEYS)[number]) => mapOf(key).subRegions.map((s) => s.id);

describe('isKnownSubRegion', () => {
  test.each(REGION_KEYS)('%s: every sub-region of its own map is known, on both sides of a paired region', (key) => {
    expect(subIds(key).length).toBeGreaterThan(0);
    for (const sub of subIds(key)) {
      expect(isKnownSubRegion(idOf(key), sub)).toBe(true);
      if (REGIONS[key].sided) expect(isKnownSubRegion(regionIdFor(key, 'right'), sub)).toBe(true);
    }
  });

  test('the shoulder map holds exactly the five sub-regions the app always used (nothing changes for it)', () => {
    expect([...subIds('shoulder')].sort()).toEqual([...SUB_REGIONS].sort());
    for (const sub of SUB_REGIONS) expect(isKnownSubRegion('shoulder_right', sub)).toBe(true);
  });

  test.each(REGION_KEYS)('%s: a typo, an empty id and a made-up id are not known', (key) => {
    for (const bad of ['', ' ', 'typo', 'FRONT', `${subIds(key)[0]} `, `x${subIds(key)[0]}`, 'constructor', '__proto__', 'toString']) {
      expect(isKnownSubRegion(idOf(key), bad)).toBe(false);
    }
  });

  test('another region\'s sub-region is not accepted: the shoulder "front" is not a knee place, a thigh is not a shoulder place', () => {
    expect(isKnownSubRegion('knee_left', 'front')).toBe(false);
    expect(isKnownSubRegion('shoulder_left', 'front_thigh')).toBe(false);
    for (const a of REGION_KEYS) {
      for (const b of REGION_KEYS.filter((k) => k !== a)) {
        for (const sub of subIds(b).filter((id) => !subIds(a).includes(id))) expect(isKnownSubRegion(idOf(a), sub)).toBe(false);
      }
    }
  });

  test('anything that is not a registered region id, or not a string, is never known', () => {
    for (const regionId of ['', 'hand', 'shoulder', 'shoulder_top', 'neck_left', 'knee', null, undefined, 3, {}]) {
      expect(isKnownSubRegion(regionId, 'front')).toBe(false);
    }
    for (const sub of [null, undefined, 3, {}, ['front'], true]) expect(isKnownSubRegion('shoulder_left', sub)).toBe(false);
  });
});
