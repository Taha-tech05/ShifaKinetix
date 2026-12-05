// Every pain zone the phone can save is on the server's closed list (the server drops a whole location when one id is not), and a muscle
// that is listed only in a neighbouring region's map still gets highlighted.
import ankleZones from '../../shared/pain_zones_ankle.json';
import kneeZones from '../../shared/pain_zones_knee.json';
import lumbarZones from '../../shared/pain_zones_lumbar.json';
import shoulderZones from '../../shared/pain_zones_shoulder.json';
import { locationFields } from '../src/movement/painZones';
import { movementsFor } from '../src/movement/regionMovements';
import { mapOf } from '../src/regions/maps';
import { meshLevelsOfStructuresIn, meshNamesOfStructuresIn } from '../src/regions/regionMap';
import { structureIdsOf } from '../src/narrowing/muscles';
import { REGION_NARROWING } from '../src/narrowing/regionData';

const LISTS = { shoulder: shoulderZones, knee: kneeZones, ankle: ankleZones, lumbar: lumbarZones } as const;

describe.each(Object.keys(LISTS) as (keyof typeof LISTS)[])('%s pain zones', (region) => {
  const listed = new Set(LISTS[region].zones.map((z) => z.id));

  it('every zone a movement offers is on the server list', () => {
    const offered = movementsFor(region).flatMap((m) => (m.pain_zones ?? []).map((z) => z.id));
    expect(offered.length).toBeGreaterThan(0);
    for (const id of offered) expect([id, listed.has(id)]).toEqual([id, true]);
  });

  it('each one is saved as answered', () => {
    for (const m of movementsFor(region)) {
      for (const z of m.pain_zones ?? []) expect(locationFields(region, { state: 'answered', zones: [z.id] })).toEqual({ painZones: [z.id], painZonesState: 'answered' });
    }
  });

  it('"it spreads" is saved where the list has it, and is otherwise unknown', () => {
    // the shoulder's ids have no prefix (shared/formats.md, ZD-5)
    const id = region === 'shoulder' ? 'spreads' : `${region}.spreads`;
    expect(locationFields(region, { state: 'answered', zones: [], spreads: true }))
      .toEqual(listed.has(id) ? { painZones: [id], painZonesState: 'answered' } : { painZones: [], painZonesState: 'unknown' });
  });

  it('not sure, or only ids that are not on the list, is unknown with no zones: never an answered "nowhere"', () => {
    const unknown = { painZones: [], painZonesState: 'unknown' };
    expect(locationFields(region, { state: 'unknown', zones: [] })).toEqual(unknown);
    expect(locationFields(region, { state: 'answered', zones: ['not_a_zone'] })).toEqual(unknown);
  });
});

describe('highlights of muscles listed in another region map', () => {
  it('a forearm muscle on the wrist list is highlighted for the wrist, from the map that has it', () => {
    const id = 'flexor_carpi_radialis_right';
    expect(mapOf('wrist').structures[id]).toBeUndefined();
    expect(meshNamesOfStructuresIn('wrist', [id]).length).toBeGreaterThan(0);
  });

  it('maps each non-shoulder candidate band onto its model meshes', () => {
    const candidate = REGION_NARROWING.knee!.muscles[0];
    const structures = structureIdsOf('knee', candidate.id, 'right');
    const names = meshNamesOfStructuresIn('knee', structures);
    const levels = meshLevelsOfStructuresIn('knee', Object.fromEntries(structures.map((id) => [id, 'higher' as const])));
    expect(names.length).toBeGreaterThan(0);
    expect(Object.keys(levels).sort()).toEqual([...names].sort());
    expect(Object.values(levels).every((level) => level === 'higher')).toBe(true);
  });

  it('ignores candidates that have no mapped mesh', () => {
    const id = 'flexor_carpi_radialis_right';
    const names = meshNamesOfStructuresIn('wrist', [id]);
    const levels = meshLevelsOfStructuresIn('wrist', { [id]: 'higher', not_in_a_map: 'low' });
    expect(names.length).toBeGreaterThan(0);
    expect(Object.values(levels).every((level) => level === 'higher')).toBe(true);
  });

  it('the elbow map has the biceps, triceps and pronator teres it names (they were missed: their names start with the head)', () => {
    for (const id of ['long_head_of_biceps_brachii_muscle_right', 'short_head_of_biceps_brachii_right',
      'lateral_head_of_triceps_brachii_muscle_right', 'superficial_head_of_pronator_teres_muscle_right', 'extensor_digitorum_right']) {
      expect([id, !!mapOf('elbow').structures[id]]).toEqual([id, true]);
    }
    expect(mapOf('neck').structures.descending_part_of_trapezius_muscle_right).toBeDefined();
  });

  it('an id in no map highlights nothing', () => {
    expect(meshNamesOfStructuresIn('chest', ['not_a_structure'])).toEqual([]);
  });
});
