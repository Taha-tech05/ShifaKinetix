// The doctor report's readable labels (presentation only): the write-up note split into candidates, and the differential's fact keys
// as words. Nothing is re-ordered or dropped; text that is not in the server's code-built form falls back to the original.
import fixture from './fixtures/serverNineMuscles.json';
import { setLanguage, t } from '../src/i18n';
import { factChips, factLabel, humanize } from '../src/reports/factLabels';
import { parseMuscleNote } from '../src/reports/writeUpNote';

beforeAll(() => setLanguage('en'));

const HIP_TIED = 'The fixed muscle questions could not settle on one muscle: if adductor_longus: confidence 1.0, From the fixed muscle questions; '
  + 'no movements were done. These cannot be separated by the answers. matched: Q_HP_GROIN, Q_HP_SQUEEZE; unmatched: none; unknown: Q_HP_INNER.; '
  + 'if adductor_magnus: confidence 1.0, From the fixed muscle questions; no movements were done. These cannot be separated by the answers. '
  + '6 muscles are this close; 3 are shown, equal scores in name order. matched: Q_HP_GROIN; unmatched: Q_HP_KNEE_UP; unknown: none.';

describe('the write-up note', () => {
  test('a tie is split into one candidate per muscle, in the server order, with its question ids', () => {
    const p = parseMuscleNote(HIP_TIED)!;
    expect(p.basis).toBe('questions');
    expect(p.candidates.map((c) => c.muscleId)).toEqual(['adductor_longus', 'adductor_magnus']);
    expect(p.candidates.every((c) => c.status === 'tied')).toBe(true);
    expect(p.candidates[0]).toMatchObject({ confidence: 1, matched: ['Q_HP_GROIN', 'Q_HP_SQUEEZE'], unmatched: [], unknown: ['Q_HP_INNER'], close: null });
    expect(p.candidates[1]).toMatchObject({ matched: ['Q_HP_GROIN'], unmatched: ['Q_HP_KNEE_UP'], unknown: [], close: { total: 6, shown: 3 } });
  });
  test('a single muscle is the primary match', () => {
    const p = parseMuscleNote('The fixed muscle questions point to masseter (From the fixed muscle questions; no movements were done. matched: Q_HJ_CHEEK; unmatched: none; unknown: Q_HJ_CLENCH.)')!;
    expect(p.candidates).toEqual([expect.objectContaining({ muscleId: 'masseter', status: 'primary', confidence: null, matched: ['Q_HJ_CHEEK'], unknown: ['Q_HJ_CLENCH'] })]);
  });
  test('a movement note with a cluster label and a location sentence', () => {
    const p = parseMuscleNote('Movement testing points to supraspinatus (matched: sideways_raise; unmatched: none; unknown: belly_press. Pain location fits: top of the shoulder.)')!;
    expect(p.basis).toBe('movements');
    expect(p.candidates[0]).toMatchObject({ matched: ['sideways_raise'], unknown: ['belly_press'], locationFits: 'top of the shoulder' });
  });
  test('no muscle: an empty list', () => {
    expect(parseMuscleNote('Movement testing did not point to a specific muscle.')).toEqual({ basis: 'movements', candidates: [] });
  });
  test.each(['Demo note: the movement results are listed above.', 'An AI wrote this paragraph about the muscles.', '', null])('text not in the code-built form (%p) is not parsed', (note) => {
    expect(parseMuscleNote(note)).toBeNull();
  });
  test('every code-built note in the nine-region server fixture parses, keeping the narrowing order', () => {
    const reports = (Array.isArray(fixture) ? fixture : Object.values(fixture as Record<string, unknown>)) as { muscleNote?: string | null; narrowing?: { candidates: { muscleId: string }[] } }[];
    const withNotes = reports.filter((r) => r && typeof r === 'object' && typeof r.muscleNote === 'string');
    expect(withNotes.length).toBeGreaterThan(0);
    for (const r of withNotes) {
      const p = parseMuscleNote(r.muscleNote)!;
      expect(p).not.toBeNull();
      expect(p.candidates.map((c) => c.muscleId)).toEqual(r.narrowing!.candidates.map((c) => c.muscleId));
    }
  });
});

describe('fact labels of the ranked differential', () => {
  test('raw keys become words; true is dropped, false reads "No", movements keep their result', () => {
    expect(factLabel('region_front=true', t, 'hip')).toBe('Pain in the front area');
    expect(factLabel('region_inner=false', t, 'hip')).toBe('No pain in the inner area');
    expect(factLabel('seated_knee_lift', t, 'hip')).toBe('Lift your knee, seated');
    expect(factLabel('onset=gradual', t, 'calf')).toBe('How did the calf or leg pain start?: gradual'); // the region's own question wording
    expect(factLabel('made_up_key=gradual', t, 'calf')).toBe('Made up key: gradual');
    expect(factLabel('sideways_raise=positive', t, 'shoulder')).toMatch(/\(positive\)$/);
    expect(factLabel('sideways_raise=positive', t, 'shoulder')).not.toContain('sideways_raise');
    expect(factLabel('leg_weakness_worse=true', t, 'calf')).toBe('Is there weakness in your leg that is getting worse?');
  });
  test('a question id uses the app wording; an unknown one stays readable', () => {
    expect(factLabel('Q_HP_GROIN=true', t, 'hip')).toBe('Is the pain mostly in the groin or at the front of the hip?');
    expect(factLabel('Q_NOT_A_REAL_ID', t, 'hip')).toBe('Q_NOT_A_REAL_ID');
  });
  test('chips keep the server order within each state: confirmed, against, unknown', () => {
    const chips = factChips({ matchedFacts: ['a_one=true', 'b_two=true'], contradictedFacts: ['region_inner=false'], unknownFacts: ['seated_knee_lift'] }, t, 'hip');
    expect(chips.map((c) => [c.state, c.label])).toEqual([
      ['matched', 'A one'], ['matched', 'B two'], ['contradicted', 'No pain in the inner area'], ['unknown', 'Lift your knee, seated']]);
  });
  test('humanize', () => { expect(humanize('extensor_carpi_radialis_brevis')).toBe('Extensor carpi radialis brevis'); });
});
