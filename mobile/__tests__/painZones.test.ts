import { PAIN_ZONE_BODY_PICK, PAIN_ZONE_STEP, devFlag } from '../src/chat/config';
import { feelFromIds, painZoneLive } from '../src/chat/liveAdapters';
import { en } from '../src/i18n/en';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';
import { MOVEMENTS, painZoneProblems } from '../src/movement/movements';
import { clearPainZones, painZoneAnswer, painZonesOf, recordPainZones, shouldAskPainZones } from '../src/movement/painZones';
import { buildMovementResult } from '../src/movement/result';

const withZones = MOVEMENTS[0];
const noZones = { pain_zones: undefined };

describe('pain-zone step: when it appears', () => {
  it('appears only after Pain (alone or with other feelings), with the flag on and zones in the data', () => {
    expect(shouldAskPainZones(withZones, ['pain'], true)).toBe(true);
    expect(shouldAskPainZones(withZones, ['pain', 'weak'], true)).toBe(true);
  });

  it('is skipped for No pain, Weak, Could not do it, and for Not sure / Skip (they never reach it: no feelings)', () => {
    for (const ids of [['noPain'], ['weak'], ['couldNot'], ['weak', 'couldNot'], []]) expect(shouldAskPainZones(withZones, ids, true)).toBe(false);
  });

  it('is skipped when the movement has no pain_zones (missing or empty)', () => {
    expect(shouldAskPainZones(noZones, ['pain'], true)).toBe(false);
    expect(shouldAskPainZones({ pain_zones: [] }, ['pain'], true)).toBe(false);
  });

  it('is always on in every build; the other dev switches still need __DEV__ AND the env switch', () => {
    expect(shouldAskPainZones(withZones, ['pain'], false)).toBe(false);
    expect(PAIN_ZONE_STEP).toBe(true);
    expect(shouldAskPainZones(withZones, ['pain'])).toBe(true);
    expect(PAIN_ZONE_BODY_PICK).toBe(false);
    expect(devFlag(false, '1')).toBe(false);
    expect(devFlag(true, undefined)).toBe(false);
    expect(devFlag(true, '1')).toBe(true);
  });

  it('does not change the movement answer: the same result with or without the step', () => {
    const r = buildMovementResult(withZones.id, feelFromIds(['pain', 'weak']));
    expect(r).toEqual({ movementId: withZones.id, painful: true, weak: true, unableToDo: false, measuredAngle: null, state: 'answered' });
    expect(Object.keys(r).sort()).toEqual(['measuredAngle', 'movementId', 'painful', 'state', 'unableToDo', 'weak']); // no location field
  });
});

describe('pain-zone answer', () => {
  beforeEach(clearPainZones);

  it('chips picked are answered; Not sure / Skip / nothing is unknown, never an empty "no zone"', () => {
    expect(painZoneAnswer(['front_shoulder', 'upper_arm'])).toEqual({ state: 'answered', zones: ['front_shoulder', 'upper_arm'] });
    expect(painZoneAnswer(null)).toEqual({ state: 'unknown', zones: [] });
    expect(painZoneAnswer([])).toEqual({ state: 'unknown', zones: [] });
  });

  it('is kept per movement, in memory only', () => {
    recordPainZones('a', painZoneAnswer(['x']));
    recordPainZones('b', painZoneAnswer(null));
    expect(painZonesOf('a')?.state).toBe('answered');
    expect(painZonesOf('b')?.state).toBe('unknown');
    expect(painZonesOf('c')).toBeUndefined();
  });
});

describe('pain-zone chips come from the data', () => {
  it('one chip per zone, multi-select, Not sure on, Skip as for any movement question', () => {
    const lq = painZoneLive({ id: 'm', name: 'Move' }, [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], 'Where?');
    expect(lq.chat.options.map((o) => o.id)).toEqual(['a', 'b']);
    expect(lq.chat.input).toBe('multi');
    expect(lq.chat.allow_not_sure).not.toBe(false);
    expect(lq.chat.type).toBe('movement');
  });
});

describe('pain_zones in the registry', () => {
  it('the shoulder movements have valid zones: unique ids, all three languages, a review status', () => {
    for (const m of MOVEMENTS) expect(painZoneProblems(m)).toEqual([]);
    expect(MOVEMENTS.some((m) => (m.pain_zones?.length ?? 0) > 0)).toBe(true);
  });

  it('every placeholder zone is marked "awaiting clinician review"', () => {
    for (const m of MOVEMENTS) for (const z of m.pain_zones ?? []) expect(z.review).toMatch(/awaiting clinician review/);
  });

  it('the validator catches duplicate ids, empty labels and a missing review status', () => {
    const l = { en: 'x', ur: 'x', roman: 'x' };
    const p = painZoneProblems({ id: 'm', pain_zones: [{ id: 'a', label: l, review: 'r' }, { id: 'a', label: { ...l, ur: ' ' }, review: '' }] });
    expect(p.join('|')).toMatch(/duplicate zone id a/);
    expect(p.join('|')).toMatch(/empty ur label/);
    expect(p.join('|')).toMatch(/no review status/);
  });
});

describe('i18n parity of the new string', () => {
  it('movement.whereTitle exists in English, Urdu and Roman Urdu, not empty', () => {
    for (const d of [en, ur, roman] as unknown as { movement: { whereTitle: string } }[]) expect(d.movement.whereTitle.trim().length).toBeGreaterThan(0);
  });
});
