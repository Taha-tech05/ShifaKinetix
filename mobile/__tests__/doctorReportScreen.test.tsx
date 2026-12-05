import './support/mockBody3d';
import { act, create } from 'react-test-renderer';
import { DoctorReportScreen } from '../src/reports/DoctorReportScreen';
import type { DoctorReport, DoctorReportAccess } from '../src/reports/doctorReport';
import { validDoctorReport, validPatientReport } from '../src/reports/validation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base = { audience: 'doctor', label: 'draft, awaiting clinician review', banner: 'Demo only, not for real patients.',
  gate: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] } } as const;
const item = (o: Record<string, unknown>) => ({ reason: 'r', source: 'Src 2009', label: 'draft, awaiting clinician review',
  matchedFacts: [], contradictedFacts: [], unknownFacts: [], rankRationale: 'x', ...o });

// Shape of docs/api-examples.md "The doctor report" (shoulder).
const SHOULDER = { ...base, intakeId: 'demo-1', region: 'shoulder', downstream: 'ranked',
  facts: [{ label: 'Tapped region', value: 'shoulder_right_front' }, { label: 'Do you have chest pressure or tightness now?', value: 'No' },
    { label: 'Do you have a fever?', value: 'Not sure' }],
  differential: [
    item({ condition: 'Subacromial impingement', reason: 'Demo write-up reason one', conditionId: 'subacromial_impingement', rank: 1, flagged: false, score: 0.71,
      matchedFacts: ['sideways_raise=positive'], contradictedFacts: ['can_position_hold=negative'] }),
    item({ condition: 'Rotator cuff related shoulder pain', conditionId: 'rotator_cuff_related_pain', rank: 2, flagged: false, score: 0.14 })],
  narrowing: { candidates: [{ muscleId: 'supraspinatus', confidence: 0.67, reason: 'matched: sideways_raise' }], cluster: false },
  muscleNote: 'Demo note: the movement results are listed above.', movementsNotUsed: [],
  evidence: { label: 'Reference text from StatPearls, shown as quoted. Not a diagnosis; draft, awaiting clinician review.',
    attribution: ['StatPearls Publishing, CC BY-NC-ND 4.0'],
    items: [{ conditionId: 'subacromial_impingement', passages: [{ chunkId: 'c1', title: 'Impingement', source: 'StatPearls', quote: 'A quoted sentence.' }] }] },
  writeUpBy: 'mock' };
// Knee has no condition table yet (docs/server-api.md "The region on sync events").
const KNEE_NO_TABLE = { ...base, intakeId: 'knee-1', region: 'knee', downstream: 'no_condition_table',
  facts: [{ label: 'Tapped region', value: 'knee_left' }, { label: 'Can you bear weight?', value: 'Not sure' }],
  differential: [], narrowing: { candidates: [{ muscleId: 'quadriceps', confidence: 0.5, reason: 'matched: knee_extension' }], cluster: false },
  muscleNote: null, movementsNotUsed: [], evidence: null };
// Synthetic knee report with a table: the danger condition is first as the server ranks it.
const KNEE_RANKED = { ...KNEE_NO_TABLE, intakeId: 'knee-2', downstream: 'ranked', muscleNote: null,
  differential: [
    item({ condition: 'TEST ONLY septic arthritis', conditionId: 'septic', rank: 1, flagged: true, score: 0.2 }),
    item({ condition: 'TEST ONLY meniscal tear', conditionId: 'meniscus', rank: 2, flagged: false, score: 0.9 }),
    item({ condition: 'TEST ONLY patellofemoral pain', conditionId: 'pfp', rank: 3, flagged: false, score: 0.5 })],
  evidence: { label: 'Reference', attribution: [], items: [] } };
const STOPPED = { ...base, intakeId: 'red-1', region: 'shoulder', downstream: 'blocked_by_gate',
  gate: { verdict: 'RED_FLAG', level: 'EMERGENCY', firedRules: [{ ruleId: 'R1', matchedAnswers: ['chest_pain'], source: 'Src', reason: 'Chest pressure now' }] },
  facts: [{ label: 'Chest pressure', value: 'Yes' }], differential: [], narrowing: null, muscleNote: null, movementsNotUsed: [], evidence: null };

let tree: ReturnType<typeof create>;
const out = () => JSON.stringify(tree.toJSON());
async function press(label: string) {
  const button = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
  expect(button).toBeDefined();
  await act(async () => { button.props.onPress(); });
}
async function show(r: unknown, role: DoctorReportAccess['role'] = 'doctor') {
  const load = jest.fn(async () => r as DoctorReport);
  await act(async () => { tree = create(<DoctorReportScreen access={{ role, load }} />); });
  return load;
}
afterEach(() => { if (tree) act(() => tree.unmount()); });

describe('validation of the current doctor report shape', () => {
  test.each([['shoulder', SHOULDER], ['knee without a table', KNEE_NO_TABLE], ['knee ranked', KNEE_RANKED], ['gate stopped', STOPPED]])(
    'accepts %s', (_n, r) => expect(validDoctorReport(r)).toBe(true));
  test('the original six-field shape still validates', () => {
    expect(validDoctorReport({ audience: 'doctor', label: 'draft, awaiting clinician review', intakeId: 'a', facts: [],
      gate: { verdict: 'SAFE', firedRules: [] }, differential: [{ condition: 'c', reason: 'r', source: 's' }] })).toBe(true);
  });
  test.each([
    ['an unknown top-level key', { ...SHOULDER, secret: 1 }], ['an unknown item key', { ...SHOULDER, differential: [{ ...SHOULDER.differential[0], extra: 1 }] }],
    ['a patient audience', { ...SHOULDER, audience: 'patient' }], ['a wrong label', { ...SHOULDER, label: 'approved' }],
    ['a differential with no condition table', { ...KNEE_NO_TABLE, differential: SHOULDER.differential }],
    ['a differential from a stopped gate', { ...STOPPED, differential: SHOULDER.differential }],
    ['a bad downstream', { ...SHOULDER, downstream: 'maybe' }], ['a bad evidence passage', { ...SHOULDER, evidence: { label: 'l', attribution: [], items: [{ conditionId: 'c', passages: [{ quote: 1 }] }] } }],
  ])('rejects %s', (_n, r) => expect(validDoctorReport(r)).toBe(false));
  test('the patient report is unchanged: it still rejects any differential, score or condition', () => {
    const patient = { audience: 'patient', intakeId: 'a', banner: 'b', talkToDoctor: true, status: 'READY', musclesThatMayBeInvolved: [], cluster: false, guidance: 'g' };
    expect(validPatientReport(patient)).toBe(true);
    for (const extra of [{ differential: [] }, { score: 1 }, { condition: 'x' }, { region: 'knee' }, { evidence: null }]) expect(validPatientReport({ ...patient, ...extra })).toBe(false);
  });
});

describe('DoctorReportScreen', () => {
  test('shoulder: header, gate, facts, narrowing, differential in server order, write-up label, evidence with credit', async () => {
    await show(SHOULDER);
    await press('Write-up. Expand');
    // first view: nothing technical (sources, ids, scores, reference text) until the doctor asks for it
    for (const w of ['demo-1', 'Source: Src 2009', 'A quoted sentence.', 'Score 0.71']) expect(out()).not.toContain(w);
    for (const w of ['Draft, awaiting clinician review', 'AI-generated, not a diagnosis']) expect(out()).toContain(w);
    const toggle = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === 'Show sources and technical details')[0];
    await act(async () => { toggle.props.onPress(); });
    await press('Reference text. Expand');
    const s = out();
    for (const w of ['Shoulder', 'demo-1', 'Verdict: SAFE', 'Draft, awaiting clinician review', 'Demo only', 'Subacromial impingement', 'Source: Src 2009',
      'Supraspinatus', 'AI-generated, not a diagnosis', 'never reorders', 'A quoted sentence.', 'Credit: StatPearls Publishing, CC BY-NC-ND 4.0', 'Score 0.71']) {
      expect(s).toContain(w);
    }
    expect(s.indexOf('Subacromial impingement')).toBeLessThan(s.indexOf('Rotator cuff related shoulder pain'));
  });
  test('write-up: a code-built note becomes one card per candidate; evidence pills are words, in the server order', async () => {
    const note = 'The fixed muscle questions could not settle on one muscle: if adductor_longus: confidence 1.0, From the fixed muscle questions; '
      + 'no movements were done. These cannot be separated by the answers. matched: Q_HP_GROIN; unmatched: none; unknown: Q_HP_INNER.; '
      + 'if pectineus: confidence 1.0, From the fixed muscle questions; no movements were done. These cannot be separated by the answers. '
      + 'matched: Q_HP_GROIN; unmatched: none; unknown: none.';
    const HIP = { ...SHOULDER, intakeId: 'hip-1', region: 'hip', muscleNote: note,
      narrowing: { candidates: [{ muscleId: 'adductor_longus', confidence: 1, reason: 'r' }, { muscleId: 'pectineus', confidence: 1, reason: 'r' }], cluster: true },
      differential: [item({ condition: 'TEST ONLY groin strain', conditionId: 'groin', rank: 1, flagged: false,
        matchedFacts: ['region_front=true'], contradictedFacts: ['region_inner=false'], unknownFacts: ['seated_knee_lift'] })], evidence: null };
    expect(validDoctorReport(HIP)).toBe(true);
    await show(HIP);
    await press('Write-up. Expand');
    const s = out();
    for (const w of ['Adductor longus', 'Pectineus', 'Tied candidate', 'Is the pain mostly in the groin or at the front of the hip?',
      'AI-generated, not a diagnosis', 'Pain in the front area', 'No pain in the inner area', 'Lift your knee, seated']) expect(s).toContain(w);
    for (const w of ['if adductor_longus', 'Q_HP_GROIN', 'region_front=true', 'region_inner=false', 'seated_knee_lift']) expect(s).not.toContain(w);
    expect(s.indexOf('Adductor longus')).toBeLessThan(s.indexOf('Pectineus'));
    // against is the amber warning look, labelled in words (never colour alone)
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Contradicted: No pain in the inner area').length).toBeGreaterThan(0);
  });
  test('write-up: text that is not in the code-built form is shown as it is', async () => {
    await show(SHOULDER);
    await press('Write-up. Expand');
    expect(out()).toContain('Demo note: the movement results are listed above.');
  });
  test('an unsure fact is shown as Not sure, never as No', async () => {
    await show({ ...SHOULDER, facts: [{ label: 'Fever', value: 'unknown' }] });
    await press('All answers. Expand');
    expect(out()).toContain('Fever: Not sure');
    expect(out()).not.toContain('Fever: No"');
  });
  test('knee without a table: calm message, gate/facts/narrowing, no differential list', async () => {
    await show(KNEE_NO_TABLE);
    await press('All answers. Expand');
    const s = out();
    expect(s).toContain('No condition table for this region yet; showing the gate result, facts and narrowing only.');
    expect(s).toContain('Knee'); expect(s).toContain('Quadriceps'); expect(s).toContain('Can you bear weight?: Not sure');
    expect(s).not.toContain('Ranked differential');
    expect(s).not.toContain('AI-generated');
  });
  test('knee with a table: the danger condition is marked and first; the server order is never re-sorted by score', async () => {
    await show(KNEE_RANKED);
    const s = out();
    expect(s).toContain('Danger condition');
    expect(s.indexOf('TEST ONLY septic arthritis')).toBeLessThan(s.indexOf('TEST ONLY meniscal tear'));
    expect(s.indexOf('TEST ONLY meniscal tear')).toBeLessThan(s.indexOf('TEST ONLY patellofemoral pain'));
    expect(s.match(/Danger condition/g)!.length).toBeGreaterThanOrEqual(1);
  });
  test('scores are not shown when the server does not send them', async () => {
    await show({ ...KNEE_RANKED, differential: KNEE_RANKED.differential.map((d) => { const { score: _s, ...rest } = d as Record<string, unknown>; return rest; }) });
    expect(out()).not.toContain('Score ');
  });
  test('gate not SAFE: only the gate result and facts, no differential, narrowing, write-up or evidence', async () => {
    await show(STOPPED);
    await press('All answers. Expand');
    const s = out();
    expect(s).toContain('Chest pressure now'); expect(s).toContain('Chest pressure: Yes'); expect(s).toContain('Urgent');
    for (const w of ['Ranked differential', 'AI-generated', 'Reference text', 'Muscles that may be involved']) expect(s).not.toContain(w);
  });
  test('loading state, then an error in plain words (no raw server text)', async () => {
    let fail: (e: Error) => void = () => undefined;
    const load = jest.fn(() => new Promise<DoctorReport>((_r, rej) => { fail = rej; }));
    await act(async () => { tree = create(<DoctorReportScreen access={{ role: 'doctor', load }} />); });
    expect(out()).toContain('Loading the report');
    await act(async () => { fail(new Error('SECRET server detail 500')); });
    expect(out()).toContain('could not be loaded');
    expect(out()).not.toContain('SECRET');
  });
  test('an invalid report (unknown key) is refused whole', async () => {
    await show({ ...SHOULDER, secret: 1 });
    expect(out()).toContain('could not be loaded');
    expect(out()).not.toContain('Subacromial');
  });
  test.each(['patient', 'physiotherapist', 'anonymous'] as const)('%s gets nothing and no call is made', async (role) => {
    const load = await show(SHOULDER, role);
    expect(load).not.toHaveBeenCalled();
    expect(out()).not.toContain('Subacromial');
    expect(out()).not.toContain('Ranked differential');
  });
});
