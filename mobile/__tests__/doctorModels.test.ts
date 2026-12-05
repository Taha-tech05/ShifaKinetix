import { answerChanges, auditTabs, snapshots, verdictChanges } from '../src/doctor/auditModel';
import { highlightPlan, muscleRows, panelNote, selectionFacts } from '../src/doctor/assessment';
import { CARE_ORDER, careColors, careKey } from '../src/doctor/careLevel';
import { agoParts, clock, dayKey } from '../src/doctor/time';
import { withDays } from '../src/doctor/ChatParts';
import { t } from '../src/i18n';
import type { TKey } from '../src/i18n';
import { keyFacts, ruleLine } from '../src/reports/reportModel';
import { validDoctorReport } from '../src/reports/validation';
import { darkPalette, lightPalette } from '../src/ui/theme';
import type { AuditTrail } from '../src/reports/validation';

describe('care level badge', () => {
  test('is the gate\'s own verdict and level, nothing else', () => {
    expect(careKey('RED_FLAG', 'EMERGENCY')).toBe('EMERGENCY');
    expect(careKey('RED_FLAG', 'URGENT')).toBe('URGENT');
    expect(careKey('SAFE', 'SOON')).toBe('SOON');
    expect(careKey('SAFE', 'ROUTINE')).toBe('ROUTINE');
    expect(careKey('CLARIFY', null)).toBe('CLARIFY');
  });
  test('a missing verdict, or a SAFE with no level, is "not recorded" and never looks safe', () => {
    expect(careKey(null, null)).toBe('NONE');
    expect(careKey(undefined, 'ROUTINE')).toBe('NONE');
    expect(careKey('SAFE', null)).toBe('NONE');
  });
  test('a red flag with no level is URGENT, never a lower level', () => {
    expect(careKey('RED_FLAG', null)).toBe('URGENT');
  });
  // Taha's decision (2026-12-05): red marks urgency, Emergency and Urgent; nothing below Urgent is ever red
  test('only Emergency and Urgent are red; Soon and Clarify use the warning colours, Routine the safe colours', () => {
    for (const c of [lightPalette, darkPalette]) {
      const reds = new Set([c.danger, c.dangerTint, c.dangerDark, c.dangerBorder]);
      expect(careColors('EMERGENCY', c).bg).toBe(c.danger);
      expect(careColors('URGENT', c).bg).toBe(c.dangerTint);
      expect(careColors('URGENT', c).border).toBe(c.dangerBorder);
      for (const k of ['SOON', 'ROUTINE', 'CLARIFY', 'NONE'] as const) {
        const col = careColors(k, c);
        expect(reds.has(col.bg) || reds.has(col.border) || reds.has(col.fg)).toBe(false);
      }
      expect(careColors('SOON', c).bg).toBe(c.cautionTint);
      expect(careColors('ROUTINE', c).bg).toBe(c.safeTint);
    }
  });
  test('lists put the most worrying first', () => {
    expect(CARE_ORDER.EMERGENCY).toBeLessThan(CARE_ORDER.URGENT);
    expect(CARE_ORDER.URGENT).toBeLessThan(CARE_ORDER.CLARIFY);
    expect(CARE_ORDER.CLARIFY).toBeLessThan(CARE_ORDER.ROUTINE);
  });
});

describe('time', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  test('ago', () => {
    expect(agoParts('2026-12-02T11:59:30Z', now).key).toBe('doctorUi.agoNow');
    expect(agoParts('2026-12-02T11:30:00Z', now)).toEqual({ key: 'doctorUi.agoMin', n: 30 });
    expect(agoParts('2026-12-02T09:00:00Z', now)).toEqual({ key: 'doctorUi.agoHour', n: 3 });
    expect(agoParts('2026-11-30T12:00:00Z', now)).toEqual({ key: 'doctorUi.agoDay', n: 2 });
  });
  test('an unreadable or future time is "just now", never an invented age', () => {
    expect(agoParts('nonsense', now).key).toBe('doctorUi.agoNow');
    expect(agoParts('2027-01-01T00:00:00Z', now).key).toBe('doctorUi.agoNow');
    expect(clock('nonsense')).toBe('');
    expect(dayKey('nonsense')).toBe('');
  });
});

const report = (over: object = {}) => ({
  audience: 'doctor', label: 'draft, awaiting clinician review', intakeId: 'i', gate: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] },
  facts: [], differential: [], ...over,
});

describe('the selection and the muscles', () => {
  const sel = { regionId: 'shoulder_left', subRegionId: 'back', point: { x: 1, y: 2, z: 3 }, hitStructure: { name: 'Supraspinatus Muscle', meshName: 'Supraspinatus_mesh', kind: 'muscle' as const }, layer: 'muscle' as const };
  test('side, area, point and structure are read from the saved selection; absent parts are null', () => {
    expect(selectionFacts(sel)).toEqual({ side: 'left', subRegion: 'back', point: { x: 1, y: 2, z: 3 }, hitStructure: 'Supraspinatus Muscle' });
    expect(selectionFacts({ ...sel, regionId: 'lumbar', point: null, hitStructure: null })).toEqual({ side: null, subRegion: 'back', point: null, hitStructure: null });
    expect(selectionFacts(null)).toBeNull();
    expect(selectionFacts(undefined)).toBeNull();
  });
  const narrowing = { cluster: false, candidates: [{ muscleId: 'supraspinatus', confidence: 0.8, reason: 'a' }, { muscleId: 'infraspinatus', confidence: 0.5, reason: 'b' }, { muscleId: 'teres_minor', confidence: 2, reason: 'c' }] };
  test('the server\'s order and scores are kept; the first is top, bars are clamped to 0..1', () => {
    const rows = muscleRows(narrowing);
    expect(rows.map((r) => r.muscleId)).toEqual(['supraspinatus', 'infraspinatus', 'teres_minor']);
    expect(rows.map((r) => r.group)).toEqual(['top', 'other', 'other']);
    expect(rows[2].confidence).toBe(1);
    expect(rows[0].name).toBe('Supraspinatus');
  });
  test('a cluster is one group', () => {
    expect(muscleRows({ ...narrowing, cluster: true }).map((r) => r.group)).toEqual(['top', 'top', 'top']);
  });
  test('a stopped gate gets the pin and the structure only, and the urgent note', () => {
    const plan = highlightPlan('shoulder', sel, narrowing, 'RED_FLAG');
    expect(plan.markers).toEqual([sel.point]);
    expect(plan.strong).toEqual(['Supraspinatus_mesh']);
    expect(plan.light).toEqual([]);
    expect(muscleRows(narrowing)).toHaveLength(3);
    expect(panelNote('RED_FLAG', narrowing)).toBe('urgent');
    expect(panelNote('CLARIFY', null)).toBe('urgent');
  });
  test('SAFE with no ranked muscle says narrowing is still going on; with muscles there is no note', () => {
    expect(panelNote('SAFE', { cluster: false, candidates: [] })).toBe('still');
    expect(panelNote('SAFE', null)).toBe('still');
    expect(panelNote('SAFE', narrowing)).toBeNull();
  });
  test('no selection: no marker', () => {
    expect(highlightPlan('shoulder', null, narrowing, 'SAFE').markers).toEqual([]);
  });
});

describe('the report model', () => {
  const tt = (k: TKey, p?: Record<string, string | number>) => t(k, p);
  test('seven key facts, unknown is "Not sure", missing is "Not recorded", never blank', () => {
    const facts = keyFacts([
      { label: 'When did the pain start?', value: 'unknown' },
      { label: 'Which side is the shoulder pain on?', value: 'Left' },
      { label: 'How long has it lasted (weeks)?', value: '3 weeks' },
    ], tt);
    expect(facts).toHaveLength(7);
    expect(facts[0]).toMatchObject({ value: 'Not sure', recorded: true });
    expect(facts.find((f) => f.id === 'doctorUi.fact.side')?.value).toBe('Left');
    expect(facts.find((f) => f.id === 'doctorUi.fact.illness')).toMatchObject({ value: 'Not recorded', recorded: false });
    for (const f of facts) expect(f.value.trim()).not.toBe('');
  });
  test('a fact label is used once', () => {
    const facts = keyFacts([{ label: 'Pain on the left side', value: 'Yes' }], tt);
    expect(facts.filter((f) => f.recorded)).toHaveLength(1);
  });
  test('the catch-all rule is explained in words; every other rule shows its own reason, with the id kept apart', () => {
    const bad = ruleLine({ ruleId: 'INPUT_INVALID', matchedAnswers: [], source: 'policy', reason: 'Invalid or conflicting answers; clinical review required.' }, tt);
    expect(bad.reason).not.toContain('Invalid or conflicting');
    expect(bad.id).toBe('INPUT_INVALID');
    const real = ruleLine({ ruleId: 'H_chest', matchedAnswers: ['chest'], source: 'NHS', reason: 'Chest pain with breathlessness.' }, tt);
    expect(real).toEqual({ reason: 'Chest pain with breathlessness.', source: 'NHS', id: 'H_chest' });
  });
  test('the doctor report accepts a selection (or none) and refuses a malformed one', () => {
    expect(validDoctorReport(report({ selection: null }))).toBe(true);
    expect(validDoctorReport(report())).toBe(true);
    expect(validDoctorReport(report({ selection: { regionId: 'knee_left', subRegionId: 'front', point: { x: 0, y: 1, z: 2 }, hitStructure: null, layer: 'muscle' } }))).toBe(true);
    expect(validDoctorReport(report({ selection: { regionId: 'knee_left', subRegionId: 'front', point: { x: 'a', y: 1, z: 2 }, hitStructure: null, layer: null } }))).toBe(false);
    expect(validDoctorReport(report({ selection: { regionId: 'knee_left', subRegionId: 'front', point: null, hitStructure: null, layer: null, extra: 1 } }))).toBe(false);
  });
});

const trail = (over: Partial<AuditTrail> = {}): AuditTrail => ({
  intakeId: 'i', ruleVersion: 'v', gateRuns: [], answerHistory: [], contextHistory: [], doctorActions: [], ...over,
});
const ans = (seq: number, questionId: string, value: unknown, state = 'answered') => ({ seq, receivedAt: `2026-12-0${seq}T10:00:00Z`, questionId, answer: { value, state }, contentVersion: 'v', idempotencyKey: `k${seq}` });

describe('the audit model', () => {
  test('answer changes are old to new, in the order received; unknown is "unknown", never false', () => {
    const changes = answerChanges([ans(1, 'a', true), ans(3, 'a', false), ans(2, 'b', 1), ans(4, 'b', null, 'unknown'), ans(5, 'c', true)]);
    expect(changes.map((c) => [c.questionId, c.from, c.to])).toEqual([['a', 'true', 'false'], ['b', '1', 'unknown']]);
  });
  test('the same answer sent again is not a change', () => {
    expect(answerChanges([ans(1, 'a', true), ans(2, 'a', true)])).toEqual([]);
  });
  test('verdict changes and snapshots', () => {
    const run = (id: number, verdict: 'SAFE' | 'RED_FLAG') => ({ id, ts: 't', cause: 'c', verdict, firedRules: [], ruleVersion: 'v' });
    expect(verdictChanges([run(1, 'SAFE'), run(2, 'SAFE'), run(3, 'RED_FLAG'), run(4, 'SAFE')])).toBe(2);
    expect(snapshots([{ seq: 1, receivedAt: 't', context: { movements: [1, 2], appAnswers: [1], narrowingTrail: [] }, contentVersion: 'v', idempotencyKey: 'k' }]))
      .toEqual([{ seq: 1, at: 't', movements: 2, answers: 1, narrowing: 0 }]);
  });
  test('only tabs with entries are offered; nothing is made up', () => {
    expect(auditTabs(trail())).toEqual([]);
    expect(auditTabs(trail({ doctorActions: [{ id: 1, at: 't', doctorId: 'd', action: 'viewed_audit' }] }))).toEqual(['views']);
    expect(auditTabs(trail({ answerHistory: [ans(1, 'a', true)] }))).toEqual([]);
    expect(auditTabs(trail({ answerHistory: [ans(1, 'a', true), ans(2, 'a', false)] }))).toEqual(['answers']);
  });
});

describe('chat day separators', () => {
  test('one separator before the first message of each day, order untouched', () => {
    const at = (d: string) => new Date(`2026-12-${d}T12:00:00`).toISOString();
    const rows = withDays([
      { id: '1', side: 'other', author: 'p', text: 'a', at: at('01') }, { id: '2', side: 'doctor', author: 'd', text: 'b', at: at('01') },
      { id: '3', side: 'other', author: 'p', text: 'c', at: at('02') },
    ]);
    expect(rows.map((r) => (r.kind === 'day' ? 'day' : r.item.id))).toEqual(['day', '1', '2', 'day', '3']);
  });
});
