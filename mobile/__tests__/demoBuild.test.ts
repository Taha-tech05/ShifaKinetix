// The demo build's settings (T19). No developer switch, no server address, and the pain trace off until every condition of
// docs/review/zd-s7-trace-other-regions.md is met (the phone check is not done). Change that line only with that record.
import { readFileSync } from 'fs';
import { join } from 'path';
import eas from '../eas.json';

const env: Record<string, string> = eas.build.demo.env;

test('an installable APK for the team, not a store build', () => {
  expect(eas.build.demo.distribution).toBe('internal');
  expect(eas.build.demo.android.buildType).toBe('apk');
});

test('exactly these settings', () => {
  expect(env).toEqual({
    EXPO_PUBLIC_ALLOW_LOCAL_HTTP: '1', EXPO_PUBLIC_CHAT_UI: '1', EXPO_PUBLIC_DESCRIPTION: '1', EXPO_PUBLIC_PAIN_TRACE: '0',
  });
  expect(Object.keys(env).filter((k) => /DEV_|DISABLE|SIMPLE|API_URL/.test(k))).toEqual([]);
});

test('typing on safety questions is on in every build (T17), with no developer switch', () => {
  const config = readFileSync(join(__dirname, '..', 'src', 'chat', 'config.ts'), 'utf8');
  expect(config).toContain('export const FREE_TEXT_ON_RED_FLAG = true;');
  expect(config).toContain('export const FREE_TEXT_COMPOSER = true;');
});

test('the Expo Go start script takes its settings from the demo profile and clears the others first', () => {
  const script = readFileSync(join(__dirname, '..', 'scripts', 'start-demo.ps1'), 'utf8');
  expect(script).toContain('.build.demo');
  expect(script.indexOf('Remove-Item "env:')).toBeLessThan(script.indexOf('$demo.env.PSObject.Properties'));
});
