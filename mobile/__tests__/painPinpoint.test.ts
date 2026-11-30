import type { PickResult } from '../src/components/body3d/Body3D';
import { en } from '../src/i18n/en';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';
import { MOVEMENTS } from '../src/movement/movements';
import { MAX_POINTS, canPinpoint, elsewhereId, newPin, pinAnswer, pinReduce, pinVisuals, zoneForPick, zoneMeshNames } from '../src/movement/painZones';
import type { PinAction, PinState } from '../src/movement/painZones';
import { REGION_MAP, structuresIn } from '../src/regions/regionMap';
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

  it('outside the region goes to the elsewhere id (no prefix on the shoulder): another body area, the other shoulder, a sub-region no zone covers', () => {
    expect(elsewhereId('shoulder')).toBe('elsewhere');
    expect(elsewhereId('knee')).toBe('knee.elsewhere');
    expect(zoneForPick(m, 'right', { type: 'outOfScope', packRegion: 'neck' })).toBe('elsewhere');
    expect(zoneForPick(m, 'right', sel('shoulder_left', 'front'))).toBe('elsewhere');
    const onlyTop = { region: 'shoulder', pain_zones: [{ id: 'z', label: { en: 'z', ur: 'z', roman: 'z' }, review: 'r', subRegions: ['top' as SubRegionId] }] };
    expect(zoneForPick(onlyTop, 'right', sel('shoulder_right', 'back'))).toBe('elsewhere');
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
    const s = run([{ type: 'tap', zoneId: 'elsewhere', point: null }, { type: 'confirm' }, { type: 'done' }]);
    expect(pinAnswer(s)?.zones).toEqual(['elsewhere']);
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

describe('the pointed zone is lit up on the body', () => {
  it('a zone lights the meshes of the structures in its sub-regions, on the moved side only', () => {
    const front = zoneMeshNames(m, 'right', ['front_shoulder']);
    expect(front.length).toBeGreaterThan(0);
    expect(front).toEqual(structuresIn('shoulder_right', 'front').flatMap((x) => x.structure.meshNames).filter((n, i, a) => a.indexOf(n) === i));
    expect(zoneMeshNames(m, 'left', ['front_shoulder'])).toEqual(structuresIn('shoulder_left', 'front').flatMap((x) => x.structure.meshNames).filter((n, i, a) => a.indexOf(n) === i));
  });

  it('several zones are joined without repeats; "elsewhere" and unknown ids light nothing; nothing pointed lights nothing', () => {
    const both = zoneMeshNames(m, 'right', ['front_shoulder', 'top_shoulder']);
    expect(new Set(both).size).toBe(both.length);
    expect(zoneMeshNames(m, 'right', ['elsewhere', 'nope'])).toEqual([]);
    expect(zoneMeshNames(m, 'right', [])).toEqual([]);
  });
});

const meshesOf = (side: 'right' | 'left', sub: SubRegionId) => [...new Set(structuresIn(`shoulder_${side}`, sub).flatMap((x) => x.structure.meshNames))];
const visuals = (s: PinState, active = true) => pinVisuals(m, 'right', s, active);

describe('the pointed zone is tinted as one patch, with a small marker as a secondary cue', () => {
  it('tap -> the tinted meshes are exactly those of the zone sub-regions, and the marker is at the tapped point', () => {
    const s = run([{ type: 'tap', zoneId: 'front_shoulder', point: P }]);
    expect(visuals(s).tintNames).toEqual(meshesOf('right', 'front'));
    expect(visuals(s).markers).toEqual([P]);
  });

  it('outside any zone -> elsewhere: nothing is tinted and there is no point to mark (the text confirmation names it)', () => {
    const s = run([{ type: 'tap', zoneId: 'elsewhere', point: null }]);
    expect(visuals(s)).toEqual({ tintNames: [], markers: [] });
  });

  it('Adjust takes the tint of the candidate away; the next tap replaces it', () => {
    const tapped = run([{ type: 'tap', zoneId: 'front_shoulder', point: P }]);
    expect(visuals(pinReduce(tapped, { type: 'adjust' })).tintNames).toEqual([]);
    expect(visuals(pinReduce(tapped, { type: 'tap', zoneId: 'top_shoulder', point: P })).tintNames).toEqual(meshesOf('right', 'top'));
  });

  it('up to 3 points, each shaded; the fourth tap changes nothing', () => {
    const three = run(['front_shoulder', 'top_shoulder', 'back_shoulder'].flatMap(tapConfirm));
    expect(visuals(three).tintNames).toEqual([...new Set([...meshesOf('right', 'front'), ...meshesOf('right', 'top'), ...meshesOf('right', 'back')])]);
    expect(visuals(pinReduce(three, { type: 'tap', zoneId: 'side_shoulder', point: P }))).toEqual(visuals(three));
  });

  it('everything is cleared when the step ends (Done or "cannot point"), and when it is not active (another movement, leaving the screen)', () => {
    const confirmed = run(tapConfirm('front_shoulder'));
    expect(visuals(confirmed).tintNames.length).toBeGreaterThan(0);
    expect(visuals(pinReduce(confirmed, { type: 'done' }))).toEqual({ tintNames: [], markers: [] });
    expect(visuals(run([...tapConfirm('front_shoulder'), { type: 'cant' }]))).toEqual({ tintNames: [], markers: [] });
    expect(visuals(confirmed, false)).toEqual({ tintNames: [], markers: [] });
    expect(visuals(newPin())).toEqual({ tintNames: [], markers: [] }); // a fresh step (restart, new movement) starts with nothing
  });

  it('a double tap on Done saves once: the second Done is the same state, so no second answer is made', () => {
    const done = run([...tapConfirm('front_shoulder'), { type: 'done' }]);
    expect(pinReduce(done, { type: 'done' })).toBe(done);
  });
});

describe('only the zone label is shown, never a muscle name', () => {
  it('no zone label (English, Urdu, Roman) contains the name of any mapped structure', () => {
    const labels = MOVEMENTS.flatMap((mv) => (mv.pain_zones ?? []).flatMap((z) => [z.label.en, z.label.ur, z.label.roman])).map((x) => x.toLowerCase());
    const names = Object.values(REGION_MAP.structures).flatMap((st) => [st.label, st.name]).map((x) => x.toLowerCase().replace(/\s*muscle$/, '').trim()).filter((x) => x.length > 3);
    expect(names.length).toBeGreaterThan(10);
    for (const l of labels) for (const n of names) expect(l.includes(n)).toBe(false);
  });

  it('what the chat shows for a tap is built from the zone label only (see painPinLive in the screen): the question text carries no structure name', () => {
    const shown = MOVEMENTS[0].pain_zones!.map((z) => z.label.en.toLowerCase()).join(' ');
    for (const st of Object.values(REGION_MAP.structures)) expect(shown.includes(st.name.toLowerCase().replace(/\s*muscle$/, '').trim())).toBe(false);
  });
});
