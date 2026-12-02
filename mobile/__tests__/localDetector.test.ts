// The phone's phrase detector against the server's, on the same cases (server/tests/test_phone_detector_parity.py).
import { canCheckTyped, detect, normalize } from '../src/description/localDetector';
import { REGION_KEYS } from '../src/regions/registry';
import fixture from './fixtures/detectorParity.json';

const { cases, supported } = fixture as unknown as { supported: string[]; cases: { region: string; text: string; hits: [string, unknown, string][] }[] };

test('typed words can be checked in exactly the regions where the server checks them', () => {
  expect(REGION_KEYS.filter(canCheckTyped).sort()).toEqual(supported);
});

test('every shared case gives the same hits as the server', () => {
  const wrong = cases.flatMap((c) => {
    const got = (detect(c.text, c.region) ?? []).map((h) => [h.questionId, h.value, h.entryId]).sort();
    return JSON.stringify(got) === JSON.stringify(c.hits) ? [] : [{ region: c.region, text: c.text, expected: c.hits, got }];
  });
  expect(wrong.slice(0, 5)).toEqual([]);
  expect(cases.length).toBeGreaterThan(500);
  expect(cases.filter((c) => c.hits.length > 0).length).toBeGreaterThan(200);
});

test('a region with no list is "not checked" (null), never "no hit"', () => {
  expect(detect('chest pain', 'ankle')).toBeNull();
  expect(detect('chest pain', null)).toBeNull();
  expect(detect('', 'shoulder')).toEqual([]);
});

test('Urdu letter variants, diacritics and hidden characters are folded', () => {
  expect(normalize('Can’t   BREATHE!!')).toBe('cant breathe');
  expect(normalize('ي‌ ك')).toBe('ی ک');
  expect(normalize('بَا')).toBe('با');
});
