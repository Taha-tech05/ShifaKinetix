// "It spreads or travels" and "somewhere else" use the id form of each region's own list. The shoulder's has no prefix. These
// tests add the two shoulder ids to the list, as the shared file will have them (Zaid's pull request), so the saved result is
// checked end to end. Until then both are left out, as the server would leave them out.
jest.mock('../../shared/pain_zones_shoulder.json', () => {
  const real = jest.requireActual('../../shared/pain_zones_shoulder.json');
  const have = new Set(real.zones.map((z: { id: string }) => z.id));
  return { ...real, zones: [...real.zones, ...['spreads', 'elsewhere'].filter((id) => !have.has(id)).map((id) => ({ id }))] };
});

import { elsewhereId, locationFields } from '../src/movement/painZones';

test('the shoulder keeps both taps, without a prefix', () => {
  expect(locationFields('shoulder', { state: 'answered', zones: ['front_shoulder', elsewhereId('shoulder')], spreads: true }))
    .toEqual({ painZones: ['front_shoulder', 'elsewhere', 'spreads'], painZonesState: 'answered' });
});

test('"it spreads" alone is an answer, not lost', () => {
  expect(locationFields('shoulder', { state: 'answered', zones: [], spreads: true }))
    .toEqual({ painZones: ['spreads'], painZonesState: 'answered' });
});

test('regions with prefixed ids are unchanged', () => {
  expect(elsewhereId('ankle')).toBe('ankle.elsewhere');
  expect(locationFields('knee', { state: 'answered', zones: ['knee.front_thigh'], spreads: true }).painZones)
    .toEqual(['knee.front_thigh', 'knee.spreads']);
});

test('Not sure stays unknown with no zones', () => {
  expect(locationFields('shoulder', { state: 'unknown', zones: [] })).toEqual({ painZones: [], painZonesState: 'unknown' });
});
