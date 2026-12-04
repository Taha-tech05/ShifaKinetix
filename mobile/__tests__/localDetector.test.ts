// The phone's phrase detector against the server's, on the same cases (server/tests/test_phone_detector_parity.py).
import { canCheckLang, canCheckTyped, detect, normalize, READY_TYPED_LANGUAGES } from '../src/description/localDetector';
import { REGION_KEYS } from '../src/regions/registry';
import fixture from './fixtures/detectorParity.json';

const { cases, looseCases, supported } = fixture as unknown as { supported: string[]; cases: { region: string; text: string; hits: [string, unknown, string][] }[]; looseCases: { region: string; text: string; hits: [string, unknown, string][] }[] };

test('typed words can be checked in exactly the regions where the server checks them', () => {
  expect(REGION_KEYS.filter(canCheckTyped).sort()).toEqual(supported);
});

test('red-flag typing is available only in languages enabled by the server', () => {
  expect(READY_TYPED_LANGUAGES).toEqual(['en']);
  for (const region of supported) {
    expect(canCheckLang(region, 'en')).toBe(true);
    expect(canCheckLang(region, 'ur')).toBe(false);
    expect(canCheckLang(region, 'roman')).toBe(false);
  }
});

test('every shared case gives the same hits as the server', () => {
  const wrong = cases.flatMap((c) => {
    const got = (detect(c.text, c.region) ?? []).map((h) => [h.questionId, h.value, h.entryId]).sort();
    return c.hits.every((expected) => got.some((hit) => JSON.stringify(hit) === JSON.stringify(expected)))
      ? [] : [{ region: c.region, text: c.text, expected: c.hits, got }];
  });
  expect(wrong.slice(0, 5)).toEqual([]);
  expect(cases.length).toBeGreaterThan(500);
  expect(cases.filter((c) => c.hits.length > 0).length).toBeGreaterThan(200);
});

test('a region with no list is "not checked" (null), never "no hit"', () => {
  expect(detect('chest pain', 'toe')).toBeNull();
  expect(detect('chest pain', null)).toBeNull();
  expect(detect('', 'shoulder')).toEqual([]);
});

test('Urdu letter variants, diacritics and hidden characters are folded', () => {
  expect(normalize('Can’t   BREATHE!!')).toBe('cant breathe');
  expect(normalize('ي‌ ك')).toBe('ی ک');
  expect(normalize('بَا')).toBe('با');
});

test('SA-11 loose matching adds only the same fixed regional danger question', () => {
  expect(detect('my numb legs both', 'lumbar')?.map((h) => [h.questionId, h.value, h.entryId]))
    .toEqual([['both_legs', true, 'lumbar_both_legs_en']]);
  expect(detect('cannot pee at all', 'knee')).toEqual([]);
  const wrong = looseCases.flatMap((c) => {
    const got = (detect(c.text, c.region) ?? []).map((h) => [h.questionId, h.value, h.entryId]).sort();
    return JSON.stringify(got) === JSON.stringify(c.hits) ? [] : [{ region: c.region, text: c.text, got, expected: c.hits }];
  });
  expect(wrong).toEqual([]);
});
