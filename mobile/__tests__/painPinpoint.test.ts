import type { PickResult } from '../src/components/body3d/Body3D';
import { en } from '../src/i18n/en';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';
import { MOVEMENTS } from '../src/movement/movements';
import { MAX_POINTS, canPinpoint, elsewhereId, newPin, pinAnswer, pinReduce, zoneForPick } from '../src/movement/painZones';
import type { PinAction, PinState } from '../src/movement/painZones';
import type { SubRegionId } from '../src/regions/types';

const m = MOVEMENTS[0];
const sel = (regionId: string, subRegionId: SubRegionId): PickResult => ({
  type: 'selection',
  selection: { regionId, subRegionId, point: { x: 0, y: 1, z: 0 }, hitStructure: null, layer: 'muscle' },
});
const run = (actions: PinAction[], from: PinState = newPin()) => actions.reduce(pinReduce, from);
const P = { x: 0.1, y: 1.3, z: 0.05 };
const tapConfirm = (zoneId: string): PinAction[] => [{ type: 'tap', zoneId, point: P }, { type: 'confirm' }];

describe('a tap on the body resolves to a zone id of the movement', () => {
  it('each shoulder sub-region gives the zone that lists it (right shoulder, right side)', () => {
    expect(zoneForPick(m, 'right', sel('shoulder_right', 'front'))).toBe('front_shoulder');
    expect(zoneForPick(m, 'right', sel('shoulder_right', 'side'))).toBe('side_shoulder');
    expect(zoneForPick(m, 'right', sel('shoulder_right', 'top'))).toBe('top_shoulder');
    expect(zoneForPick(m, 'right', sel('shoulder_right', 'back'))).toBe('back_shoulder');
    expect(zoneForPick(m, 'right', sel('shoulder_right', 'scapular'))).toBe('shoulder_blade');
    expect(zoneForPick(m, 'left', sel('shoulder_left', 'front'))).toBe('front_shoulder');
  });

  it('outside the region goes to <region>.elsewhere: another body area, the other shoulder, a sub-region no zone covers', () => {
    expect(elsewhereId('shoulder')).toBe('shoulder.elsewhere');
    expect(zoneForPick(m, 'right', { type: 'outOfScope', packRegion: 'neck' })).toBe('shoulder.elsewhere');
    expect(zoneForPick(m, 'right', sel('shoulder_left', 'front'))).toBe('shoulder.elsewhere');
    const onlyTop = { region: 'shoulder', pain_zones: [{ id: 'z', label: { en: 'z', ur: 'z', roman: 'z' }, review: 'r', subRegions: ['top' as SubRegionId] }] };
    expect(zoneForPick(onlyTop, 'right', sel('shoulder_right', 'back'))).toBe('shoulder.elsewhere');
  });

  it('a miss on the background records nothing', () => {
    expect(zoneForPick(m, 'right', { type: 'none' })).toBeNull();
  });
});

describe('pointing or chips', () => {
  it('pointing is on when the zones say which sub-regions they cover', () => {
    expect(canPinpoint(m, { screenReader: false, showList: false })).toBe(true);
  });

  it('chips are the fallback: with a screen reader on, when the list was asked for, and for zones without subRegions', () => {
    expect(canPinpoint(m, { screenReader: true, showList: false })).toBe(false);
    expect(canPinpoint(m, { screenReader: false, showList: true })).toBe(false);
    expect(canPinpoint({ pain_zones: [{ id: 'a', label: { en: 'a', ur: 'a', roman: 'a' }, review: 'r' }] }, { screenReader: false, showList: false })).toBe(false);
    expect(canPinpoint({ pain_zones: undefined }, { screenReader: false, showList: false })).toBe(false);
  });
});

describe('pointing: confirm, adjust, cap, unknown', () => {
  it('a tap is only a candidate: Done does nothing until it is confirmed, and nothing is answered from it', () => {
    const tapped = run([{ type: 'tap', zoneId: 'front_shoulder', point: P }]);
    expect(tapped.candidate?.zoneId).toBe('front_shoulder');
    expect(pinReduce(tapped, { type: 'done' }).outcome).toBeNull();
    expect(pinAnswer(tapped)).toBeNull();
    const confirmed = pinReduce(tapped, { type: 'confirm' });
    expect(confirmed.points.map((p) => p.zoneId)).toEqual(['front_shoulder']);
    expect(pinAnswer(pinReduce(confirmed, { type: 'done' }))).toEqual({ state: 'answered', zones: ['front_shoulder'] });
  });

  it('Adjust drops the candidate; a new tap replaces it', () => {
    const s = run([{ type: 'tap', zoneId: 'a', point: P }, { type: 'adjust' }]);
    expect(s.candidate).toBeNull();
    expect(s.points).toEqual([]);
    expect(run([{ type: 'tap', zoneId: 'a', point: P }, { type: 'tap', zoneId: 'b', point: P }]).candidate?.zoneId).toBe('b');
  });

  it('Done with nothing pointed (and no "spreads") does nothing', () => {
    expect(pinReduce(newPin(), { type: 'done' }).outcome).toBeNull();
  });

  it(`at most ${MAX_POINTS} points: a fourth tap is ignored`, () => {
    const three = run(['a', 'b', 'c'].flatMap(tapConfirm));
    expect(three.points).toHaveLength(MAX_POINTS);
    const fourth = pinReduce(three, { type: 'tap', zoneId: 'd', point: P });
    expect(fourth.candidate).toBeNull();
    expect(fourth.points).toHaveLength(MAX_POINTS);
  });

  it('"spreads or travels" is kept with the zones; the same zone twice counts once', () => {
    const s = run([...tapConfirm('a'), ...tapConfirm('a'), { type: 'spreads' }, { type: 'done' }]);
    expect(pinAnswer(s)).toEqual({ state: 'answered', zones: ['a'], spreads: true });
  });

  it('"spreads" alone is an answer, and "elsewhere" is a zone id like any other (it has no point to mark)', () => {
    expect(pinAnswer(run([{ type: 'spreads' }, { type: 'done' }]))).toEqual({ state: 'answered', zones: [], spreads: true });
    const s = run([{ type: 'tap', zoneId: 'shoulder.elsewhere', point: null }, { type: 'confirm' }, { type: 'done' }]);
    expect(pinAnswer(s)?.zones).toEqual(['shoulder.elsewhere']);
  });

  it('"I cannot point to it" is unknown with no zones, never "none", and drops anything pointed so far', () => {
    const s = run([...tapConfirm('a'), { type: 'cant' }]);
    expect(s.outcome).toBe('unknown');
    expect(pinAnswer(s)).toEqual({ state: 'unknown', zones: [] });
  });

  it('once finished, a second Done (double tap), tap or "cannot" changes nothing, so the answer is saved once', () => {
    const done = run([...tapConfirm('a'), { type: 'done' }]);
    expect(pinReduce(done, { type: 'done' })).toBe(done);
    expect(pinReduce(done, { type: 'tap', zoneId: 'b', point: P })).toBe(done);
    expect(pinReduce(done, { type: 'cant' })).toBe(done);
  });
});

describe('the pointing strings are in English, Urdu and Roman Urdu', () => {
  it('every movement.where* key exists and is not empty', () => {
    const keys = ['whereTitle', 'whereTap', 'whereConfirm', 'whereYes', 'whereAdjust', 'whereMore', 'whereSpreads', 'whereCant', 'whereList', 'whereElsewhere'];
    for (const d of [en, ur, roman] as unknown as { movement: Record<string, string> }[]) for (const k of keys) expect((d.movement[k] ?? '').trim().length).toBeGreaterThan(0);
  });
});
