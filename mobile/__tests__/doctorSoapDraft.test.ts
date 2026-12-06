// The doctor's reply starting text (S/O/A/P) is meant for the PATIENT once the doctor approves it: it must never carry the ranked
// differential, a condition name, a confidence number, a percentage or score, or the words "injured", "torn" or "diagnosed".
import fixture from './fixtures/serverNineMuscles.json';
import { setLanguage, t } from '../src/i18n';
import { buildSoapCard, careSummaryText, buildSoapDraft } from '../src/doctor/soapDraft';
import type { DoctorReport } from '../src/reports/doctorReport';

beforeAll(() => setLanguage('en'));
afterAll(() => setLanguage('en'));

const reports = Object.values(fixture as unknown as Record<string, DoctorReport>);
// ("Pain score" is the patient's own 0-10 rating, a reported fact, so the word "score" alone is not checked; ranking scores are below)
const FORBIDDEN = /\b(injured|torn|diagnosed|diagnosis|confidence)\b|%/i;

const SHOULDER = {
  region: 'shoulder',
  facts: [
    { label: 'Tapped region', value: 'shoulder_right_front' },
    { label: 'When did it start?', value: 'Sudden' },
    { label: 'Do you have a fever?', value: 'Not sure' },
    { label: 'Does it wake you at night?', value: 'Yes' },
    { label: 'Did you hurt it in a fall where it may be torn or injured?', value: 'Yes' },
    { label: 'App answer Q_DQ_NIGHT', value: 'Yes' },
    { label: 'Movement sideways_raise', value: 'painful, weak' },
    { label: 'Movement belly_press', value: 'Not completed or not sure' },
  ],
  verdict: 'SAFE' as const, level: 'ROUTINE' as const,
  narrowing: { candidates: [{ muscleId: 'supraspinatus', confidence: 0.67, reason: 'matched: sideways_raise' }, { muscleId: 'infraspinatus', confidence: 0.31, reason: 'x' }], cluster: false },
};

describe('buildSoapDraft', () => {
  test('S / O / A / P from the loaded case, structures with a qualitative level only', () => {
    const text = buildSoapDraft(SHOULDER, t);
    const lines = text.split('\n');
    expect(lines[0]).toBe('S: Area: Shoulder');
    expect(text).toContain('S: Does it wake you at night? Yes');
    expect(text).toContain('O: Movement check, Raise your arm sideways: painful, weak');
    expect(text).not.toContain('sideways_raise');
    expect(text).toMatch(/O: Movement check, .+: skipped or not sure/);
    expect(text).toMatch(/O: Muscles that may be involved: Supraspinatus[^\n]*\((High|Medium|Low)\)/);
    expect(text).toMatch(/^A: Care level: Routine \(rules [^)]+\)$/m);
    expect(text).toContain('P: [Doctor: write the next step for the patient here]');
    // the order is S, O, A, P
    const first = (p: string) => lines.findIndex((l) => l.startsWith(p));
    expect(first('S:')).toBeLessThan(first('O:'));
    expect(first('O:')).toBeLessThan(first('A:'));
    expect(first('A:')).toBeLessThan(first('P:'));
    // raw ids and the unsure answer are not copied in
    expect(text).not.toContain('Q_DQ_NIGHT');
    expect(text).not.toContain('fever');
  });

  test('never a confidence number, a percentage, a score or a blocked word', () => {
    const text = buildSoapDraft(SHOULDER, t);
    expect(text).not.toMatch(FORBIDDEN);
    expect(text).not.toContain('0.67');
    expect(text).not.toContain('0.31');
    expect(text).not.toContain('67');
  });

  test.each(reports.map((r) => [r.region ?? r.intakeId, r] as const))('%s: no condition name of the ranked differential, no number from the ranking', (_n, r) => {
    const text = buildSoapDraft({ region: r.region, facts: r.facts, verdict: r.gate.verdict, level: r.gate.level, narrowing: r.narrowing }, t);
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(2000); // the server's reply limit
    expect(text).not.toMatch(FORBIDDEN);
    for (const d of r.differential) {
      expect(text).not.toContain(d.condition);
      if (d.conditionId) expect(text).not.toContain(d.conditionId);
      if (typeof d.score === 'number') expect(text).not.toContain(`Score ${d.score}`);
    }
    for (const c of r.narrowing?.candidates ?? []) expect(text).not.toContain(String(c.confidence));
  });

  test('care-level plan lines reuse the app wording; a missing line is left out', () => {
    const urgent = buildSoapDraft({ region: 'chest', facts: [], verdict: 'RED_FLAG', level: 'EMERGENCY' }, t);
    expect(urgent).toContain('P: Please see a doctor now. If it is an emergency, call Rescue 1122.');
    expect(urgent).not.toContain('O:'); // no movements, no structures (and never for a red flag)
    const soon = buildSoapDraft({ region: 'knee', facts: [], verdict: 'SAFE', level: 'SOON' }, t);
    expect(soon).toContain('P: Nothing needs emergency care, but a doctor should check this area soon.');
    const redFlagStructures = buildSoapDraft({ ...SHOULDER, verdict: 'RED_FLAG', level: 'URGENT' }, t);
    expect(redFlagStructures).not.toContain('Muscles that may be involved'); // structures only for a SAFE gate
    const nothing = buildSoapDraft({ region: null, facts: [], verdict: null, level: null }, t);
    expect(nothing).toBe('');
  });

  test('works in Urdu without English fallbacks for its own lines', () => {
    setLanguage('ur');
    const text = buildSoapDraft(SHOULDER, t);
    expect(text).toContain('حصہ:');
    expect(text).not.toMatch(FORBIDDEN);
    setLanguage('en');
  });
});

describe('SOAP card carries one primary diagnosis, not the differential', () => {
  const card = buildSoapCard({ region: 'shoulder', facts: [], verdict: 'SAFE', level: 'ROUTINE', topCondition: 'Subacromial impingement' }, t);
  test('the Assessment proposes only the top-ranked condition in its own field', () => {
    expect(card.dx).toBe('Subacromial impingement');
    expect(card.a).not.toContain('Subacromial');
  });
  test('the doctor can replace it, and the patient summary uses the replacement', () => {
    const words = careSummaryText({ ...card, dx: 'Rotator cuff strain' }, t);
    expect(words).toContain('Rotator cuff strain');
    expect(words).not.toContain('Subacromial');
  });
  test('no diagnosis, no condition line', () => {
    expect(careSummaryText({ ...card, dx: '' }, t)).not.toContain('doctor-approved possibility');
  });
});
