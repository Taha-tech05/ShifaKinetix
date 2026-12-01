// A long pasted description: the phone must check all of it. A cut-off check would call unchecked words checked.
import phrases from '../../shared/red_flag_phrases.json';
import { detect } from '../src/description/localDetector';

type Entry = { questionId: string; lang: string; region?: string; phrases: string[] };
const entry = (phrases as unknown as { entries: Entry[] }).entries.find((e) => (e.region ?? 'shoulder') === 'shoulder' && e.lang === 'en')!;

test.each([1990, 2500, 20000])('a danger phrase after %i characters is still found', (length) => {
  const text = `${'word '.repeat(Math.ceil(length / 5))}${entry.phrases[0]}`;
  expect(detect(text, 'shoulder')!.map((h) => h.questionId)).toContain(entry.questionId);
});

test('long text with no listed phrase has no hit', () => {
  expect(detect('word '.repeat(2000), 'shoulder')).toEqual([]);
});
