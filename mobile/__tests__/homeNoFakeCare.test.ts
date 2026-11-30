// Home shows no made-up appointment and never says that a doctor is doing anything: the app has no such information.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';

const GONE = ['upcoming', 'upcomingWhen', 'upcomingDoctor', 'upcomingKind', 'todaysCare', 'todaysCareBody', 'inReview'];

test.each([['en', en], ['ur', ur], ['roman', roman]] as const)('%s: the Home strings name no doctor, appointment or review', (_l, strings) => {
  const keys = Object.keys((strings as unknown as { home: Record<string, string> }).home);
  expect(keys.filter((k) => GONE.includes(k))).toEqual([]);
});

test('the Home screen uses none of them', () => {
  const source = readFileSync(join(__dirname, '../src/app/(tabs)/home.tsx'), 'utf8');
  expect(source).not.toMatch(/home\.(upcoming|todaysCare|inReview)/);
});
