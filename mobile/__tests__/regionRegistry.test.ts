import { en } from '../src/i18n/en';
import { ur } from '../src/i18n/ur';
import { roman } from '../src/i18n/roman';
import { setLanguage, t } from '../src/i18n';
import { AWAITING_NATIVE_REVIEW } from '../src/i18n/nativeReview';
import { outOfScopeMessage } from '../src/regions/messages';
import { isSelectionAllowed, isSelectionBlocked } from '../src/regions/guard';
import { REGIONS, REGION_KEYS, enabledRegionKeys, isRegionEnabled, needsReviewNotice, regionIdFor, regionKeyOf } from '../src/regions/registry';
import { SHOULDER_REGIONS, regionLabel, selectionKey, sideOfRegion } from '../src/regions/shoulder';
import { SUB_REGIONS, approximatePoint, subRegionFromPoint } from '../src/regions/subregion';
import type { BodySex, Side } from '../src/regions/types';
import { onlyEnabled } from './support/regions';

afterAll(() => setLanguage('en'));

const ids = (key: (typeof REGION_KEYS)[number]) => (REGIONS[key].sided ? [regionIdFor(key, 'left'), regionIdFor(key, 'right')] : [key]);
const dict = (d: unknown, key: string): unknown => key.split('.').reduce<unknown>((n, p) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[p] : undefined), d);

describe('region registry', () => {
  // PINNED SET. The demo shows every region (doctor review is not required for the demo; reviewStatus stays 'draft'). Changing this set
  // changes what a person can reach in the app, so it needs a deliberate review.
  it('has all 13 regions enabled', () => {
    expect(enabledRegionKeys()).toEqual(REGION_KEYS);
    expect(enabledRegionKeys()).toHaveLength(13);
  });

  it('every region has a review status, and all start as draft (only a named clinician review may change that)', () => {
    for (const k of REGION_KEYS) expect(REGIONS[k].reviewStatus).toBe('draft');
  });

  it('the review line shows for an enabled draft region, never for a reviewed one, a disabled one or an unknown id', () => {
    const restore = onlyEnabled('shoulder');
    expect(needsReviewNotice('shoulder_left')).toBe(true);
    for (const id of ['knee_left', 'neck', 'typo', 'shoulder', '', null, undefined]) expect(needsReviewNotice(id)).toBe(false);
    const entry = REGIONS.shoulder;
    try {
      entry.reviewStatus = 'reviewed';
      expect(needsReviewNotice('shoulder_right')).toBe(false);
    } finally {
      entry.reviewStatus = 'draft';
    }
    const knee = REGIONS.knee;
    try {
      knee.enabled = true; // a flipped region that is still draft shows the line
      expect(needsReviewNotice('knee_left')).toBe(true);
    } finally {
      knee.enabled = false;
    }
    restore();
  });

  it('lists the 12 new regions plus the shoulder', () => {
    expect([...REGION_KEYS].sort()).toEqual(['abdomen', 'ankle', 'calf', 'chest', 'elbow', 'forearm', 'head', 'hip', 'knee', 'lumbar', 'neck', 'shoulder', 'wrist'].sort());
  });

  it.each(REGION_KEYS)('%s: every id of the region follows the flag', (key) => {
    for (const id of ids(key)) {
      expect(regionKeyOf(id)).toBe(key);
      expect(isRegionEnabled(id)).toBe(true);
      expect(isSelectionBlocked({ regionId: id })).toBe(false);
      expect(isSelectionAllowed({ regionId: id })).toBe(true);
      const restore = onlyEnabled(); // switched off, the same id reaches nothing
      expect(isRegionEnabled(id)).toBe(false);
      expect(isSelectionBlocked({ regionId: id })).toBe(true);
      expect(isSelectionAllowed({ regionId: id })).toBe(false);
      restore();
    }
  });

  it('an id with the wrong shape is not a region (paired needs a side, midline must not have one)', () => {
    for (const id of ['shoulder', 'knee', 'neck_left', 'head_right', 'chest_left', 'lumbar_right']) {
      expect(regionKeyOf(id)).toBeNull();
      expect(isRegionEnabled(id)).toBe(false);
    }
  });

  it.each([null, undefined, '', ' ', 'typo', 'typo_left', 'Shoulder_left', 'shoulder_up', 'shoulder_', '_left', 'constructor', '__proto__', 'toString', 'hasOwnProperty_left', 'shoulder_left_top'])(
    'unknown id %p is not enabled (fails closed)',
    (id) => {
      expect(isRegionEnabled(id as string | null | undefined)).toBe(false);
      if (typeof id === 'string') expect(isSelectionBlocked({ regionId: id })).toBe(true);
    },
  );

  it('no selection yet is not "blocked" (nothing can be narrowed), and not "allowed" either', () => {
    expect(isSelectionBlocked(null)).toBe(false);
    expect(isSelectionBlocked(undefined)).toBe(false);
    expect(isSelectionAllowed(null)).toBe(false);
  });

  it('flipping one flag is the only change needed to enable a region (the guard reads the data)', () => {
    const restore = onlyEnabled('shoulder');
    const entry = REGIONS.knee;
    entry.enabled = true;
    expect(isRegionEnabled('knee_left')).toBe(true);
    expect(isSelectionBlocked({ regionId: 'knee_right' })).toBe(false);
    expect(isRegionEnabled('hip_left')).toBe(false);
    restore();
  });
});

describe('male and female models resolve to the same regions', () => {
  let restore = () => {};
  beforeAll(() => { restore = onlyEnabled('shoulder'); });
  afterAll(() => restore());
  const sexes: BodySex[] = ['male', 'female'];
  const sides: Side[] = ['right', 'left'];

  it.each(enabledRegionKeys())('%s: the same region id and sub-region for both models, on every side and sub-region', () => {
    for (const side of sides) {
      for (const sub of SUB_REGIONS) {
        const results = sexes.map((sex) => subRegionFromPoint(approximatePoint(side, sub, sex), sex));
        expect(results[0]).not.toBeNull();
        expect(results[1]).toEqual(results[0]);
        expect(results[0]!.regionId).toBe(regionIdFor('shoulder', side));
        expect(isRegionEnabled(results[0]!.regionId)).toBe(true);
      }
    }
  });

  it('a point far from the joint is out of scope for both models, never a region', () => {
    for (const sex of sexes) expect(subRegionFromPoint({ x: 0, y: 0.3, z: 0 }, sex)).toBeNull();
  });
});

describe('shoulder behaviour is unchanged', () => {
  it('sideOfRegion: the two shoulder ids as before, null for anything else', () => {
    expect(sideOfRegion('shoulder_left')).toBe('left');
    expect(sideOfRegion('shoulder_right')).toBe('right');
    for (const id of [null, undefined, '', 'knee_left', 'knee_right', 'typo', 'shoulder', 'left']) expect(sideOfRegion(id)).toBeNull();
  });

  it('SHOULDER_REGIONS: both sides, every sub-region, the same ids as before', () => {
    expect(SHOULDER_REGIONS).toHaveLength(2 * SUB_REGIONS.length);
    for (const r of SHOULDER_REGIONS) expect(r.regionId).toBe(`shoulder_${r.side}`);
    expect(selectionKey('shoulder_left', 'top')).toBe('shoulder_left_top');
  });

  it('labels read as before', () => {
    setLanguage('en');
    expect(regionLabel('shoulder_right', 'top')).toBe(`${en.regions.shoulder_right}, ${en.subRegions.top}`);
    expect(regionLabel('knee_left', 'top')).toBeNull();
  });
});

describe('strings', () => {
  it('every awaiting-review key exists in all three languages, and ur and roman are not copies of the English', () => {
    expect(AWAITING_NATIVE_REVIEW.length).toBeGreaterThan(0);
    for (const key of AWAITING_NATIVE_REVIEW) {
      const e = dict(en, key); const u = dict(ur, key); const r = dict(roman, key);
      expect(typeof e).toBe('string'); expect(typeof u).toBe('string'); expect(typeof r).toBe('string');
      expect(u).not.toBe(e); expect(r).not.toBe(e);
    }
  });

  it('with a region switched off, the out-of-scope message names the covered regions in every language', () => {
    const restore = onlyEnabled('shoulder');
    for (const lang of ['en', 'ur', 'roman'] as const) {
      setLanguage(lang);
      for (const key of enabledRegionKeys()) expect(outOfScopeMessage()).toContain(t(REGIONS[key].nameKey!));
      expect(outOfScopeMessage()).not.toContain('{{');
    }
    restore();
  });

  it('with every region on, a tap outside them just asks for a tap on the painful area', () => {
    for (const lang of ['en', 'ur', 'roman'] as const) {
      setLanguage(lang);
      expect(outOfScopeMessage()).toBe(t('body.tapArea'));
    }
  });
});
