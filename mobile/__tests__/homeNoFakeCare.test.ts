// Home shows a SAMPLE "today's care" and appointment (restored on Taha's instruction, 2026-12-01). The app has no appointments
// and no doctor activity, so each sample must say it is not real, on the card and to a screen reader.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';

const source = readFileSync(join(__dirname, '../src/app/(tabs)/home.tsx'), 'utf8');

test.each([['en', en], ['ur', ur], ['roman', roman]] as const)('%s: there are words that say a sample is not real', (_l, strings) => {
  expect((strings as unknown as { home: Record<string, string> }).home.sample.trim().length).toBeGreaterThan(5);
});

test('both sample cards show the mark, and the appointment says it to a screen reader too', () => {
  const cards = source.split('<GlassCard').filter((c) => /home\.(todaysCare|upcomingDoctor)/.test(c));
  expect(cards).toHaveLength(2);
  for (const card of cards) expect(card).toMatch(/\{t\('home\.sample'\)\}<\/AppText>/);
  expect(source).toMatch(/accessibilityLabel=\{`\$\{t\('home\.sample'\)\}/);
});
