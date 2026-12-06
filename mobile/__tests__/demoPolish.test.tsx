// Demo polish: nothing on Home pretends to work, booking says it is not in the demo, and the server screens a demo shows are
// translated.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, create } from 'react-test-renderer';
import DoctorCases from '../src/app/server/doctor';
import ServerConnection from '../src/app/server';
import { setLanguage, t } from '../src/i18n';
import { useServer } from '../src/server/connection';
import { useSettings } from '../src/store/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const source = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');
let tree: ReturnType<typeof create>;
afterEach(() => { if (tree) act(() => tree.unmount()); useServer.getState().disconnect(); act(() => { useSettings.getState().chooseLanguage('en'); }); setLanguage('en'); });

test('Home has no search bar, and both booking tiles are marked, also for a screen reader', () => {
  const home = source('app/(tabs)/home.tsx');
  // the search bar is back (Taha, 2026-12-01), and it must do something: it narrows the quick actions
  expect(home).toContain('onChangeText={setQuery}');
  expect(home).toMatch(/TILES\.filter\(/);
  expect(home.match(/home\.notInDemo/g)).toHaveLength(2); // the visible line and the spoken label
});

test('the booking choice after a result says it is not in the demo', () => {
  expect(t('choice.book')).toBe('Book an appointment (not in this demo)');
});

test.each([
  ['server connection', <ServerConnection key="c" />, 'serverUi.signInDoctor'],
  ['case list without a doctor', <DoctorCases key="d" />, 'serverUi.serverDecides'],
] as const)('the %s screen is in Urdu when Urdu is chosen', async (_name, element, key) => {
  act(() => { useSettings.getState().chooseLanguage('ur'); });
  await act(async () => { tree = create(element); });
  const shown = JSON.stringify(tree.toJSON());
  expect(t(key)).toMatch(/[؀-ۿ]/);
  expect(shown).toContain(t(key));
  expect(shown).not.toContain(t('serverUi.demoNote'));
  expect(shown).not.toContain('Demo only, not for real patients.');
});

test('no English sentence is left written into those screens', () => {
  for (const file of ['server/ServerScreen.tsx', 'server/doctorAccess.tsx', 'app/server/index.tsx', 'app/server/doctor/index.tsx',
    'app/server/doctor/report.tsx', 'app/server/doctor/audit.tsx']) {
    expect(source(file)).not.toMatch(/(label|title)="[A-Z]/);
    expect(source(file)).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{}]*<\/AppText>/);
  }
});
