// Generic screens must not hard-code "shoulder" in text or in region ids: the region comes from the registry and the i18n names.
// Shoulder DATA and shoulder-only helpers are listed in SHOULDER_ONLY on purpose; each entry is a place where the data itself is the shoulder.
import * as fs from 'fs';
import * as path from 'path';
import { en } from '../src/i18n/en';
import { ur } from '../src/i18n/ur';
import { roman } from '../src/i18n/roman';

const SRC = path.join(__dirname, '..', 'src');
const read = (f: string) => fs.readFileSync(path.join(SRC, f), 'utf8');

/** String literals (quotes and template text) that mention the shoulder, comments removed, import lines removed. */
function shoulderLiterals(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !/^\s*(import|export)\s.*from\s/.test(l))
    .map((l) => l.replace(/(^|\s)\/\/.*$/, ''))
    .join('\n');
  const hits: string[] = [];
  for (const m of code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
    const text = m[1] ?? m[2] ?? m[3] ?? '';
    if (/shoulder/i.test(text)) hits.push(text);
  }
  return hits;
}

/** Generic screens and components: no "shoulder" literal allowed. */
const GENERIC = [
  'app/report/body.tsx', 'app/report/confirm.tsx', 'app/report/basics.tsx', 'app/report/danger.tsx', 'app/report/reask.tsx',
  'app/report/safe.tsx', 'app/report/fork.tsx', 'app/report/intro.tsx', 'app/report/sex.tsx', 'app/report/urgent.tsx',
  'app/report/unclear.tsx', 'app/report/region-unavailable.tsx', 'app/report/choice.tsx', 'app/report/followup.tsx',
  'app/report/feel.tsx', 'app/report/assistant.tsx', 'app/report/doctor.tsx', 'app/report/_layout.tsx',
  'app/server/report.tsx', 'app/server/sync.tsx', 'app/server/index.tsx', 'app/index.tsx', 'app/book.tsx', 'app/about.tsx', 'app/help.tsx',
  'ui/SceneHost.tsx', 'ui/ChatHistory.tsx', 'ui/SceneSheetContent.tsx', 'components/BodyViewer.tsx', 'components/SafetyUI.tsx',
  'flow/SafeGuard.tsx', 'flow/intake.ts', 'flow/live.ts', 'regions/guard.ts', 'regions/messages.ts', 'store/session.ts',
];

/**
 * Where the shoulder is the data, not a hard-coded assumption. Kept here so the list can only shrink or be argued over in review:
 *  - regions/shoulder.ts, regions/subregion.ts: the shoulder picker, joints and sub-regions.
 *  - regions/regionMap.ts, narrowing/*: regions_shoulder.json and the shoulder question banks.
 *  - movement/*, components/movement/*: movements_shoulder.json and the shoulder-blade rig.
 *  - components/BodyPicker.tsx: the plain figure and list only know shoulder hotspots (filtered by the registry).
 *  - components/body3d/cameraRig.ts: presets anchored on the shoulder joint.
 *  - regions/registry.ts: the registry itself lists every region key, shoulder included.
 *  - dev/seedSession.ts: dev-only seeding; "shoulder" is its default region, and any other region goes through the registry.
 *  - dev/narrowingStub.ts: shoulder test data.
 *  - gate/*: owned by Saud (see docs/review/region-wiring-change-request.md); NOT edited in this change.
 */
const SHOULDER_ONLY = [
  'regions/shoulder.ts', 'regions/subregion.ts', 'regions/regionMap.ts', 'narrowing/bank.ts', 'narrowing/structureBank.ts', 'narrowing/approxArea.ts',
  'movement/movements.ts', 'components/movement/MovementPlayer.tsx', 'components/BodyPicker.tsx', 'components/body3d/cameraRig.ts', 'dev/narrowingStub.ts',
  'regions/registry.ts', 'dev/seedSession.ts',
];
const GATE_FILES_FOR_SAUD = ['gate/questionHelp.ts', 'gate/region.ts'];
// Fixed in the region-wiring change: the gate screens and the resume path no longer hard-code the shoulder.
const GATE_FILES_NOW_GENERIC = ['gate/SafetyQuestionnaire.tsx', 'gate/safetySession.ts', 'gate/sessionAdapter.ts', 'gate/safetyFlow.ts'];

describe('no hard-coded "shoulder" in generic screens', () => {
  it.each([...GENERIC, ...GATE_FILES_NOW_GENERIC])('%s', (file) => {
    expect(shoulderLiterals(read(file))).toEqual([]);
  });

  it('the shoulder-only list names files that exist', () => {
    for (const f of [...SHOULDER_ONLY, ...GATE_FILES_FOR_SAUD, ...GATE_FILES_NOW_GENERIC]) expect(fs.existsSync(path.join(SRC, f))).toBe(true);
  });

  it('the gate files that still say "shoulder" are exactly the ones in the change request (so a fix there shrinks this list)', () => {
    const still = GATE_FILES_FOR_SAUD.filter((f) => shoulderLiterals(read(f)).length > 0);
    // questionHelp: a help table for the shoulder bank (needs a per-region table). region.ts: the legacy default region is the shoulder.
    expect(still).toEqual(['gate/questionHelp.ts', 'gate/region.ts']);
  });
});

describe('no hard-coded "shoulder" in the shared strings', () => {
  // keys where the word is the data: the shoulder's own names and its anatomy
  const SHOULDER_KEYS = new Set([
    'body.rightShoulder', 'body.leftShoulder', 'movement.shoulderBlade', 'confirm.scapular', 'subRegions.scapular',
    'regions.shoulder_right', 'regions.shoulder_left', 'regionNames.shoulder',
    'care.area.shoulder', // one of the 13 area names in My Care's list
  ]);
  const flat = (o: unknown, prefix = ''): [string, string][] =>
    Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (typeof v === 'string' ? [[prefix + k, v] as [string, string]] : flat(v, `${prefix}${k}.`)));

  it('English text outside the shoulder-named keys never says shoulder', () => {
    const offenders = flat(en).filter(([key, text]) => /shoulder/i.test(text) && !SHOULDER_KEYS.has(key)).map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  it('Urdu and Roman Urdu: the word for shoulder appears only under the same keys', () => {
    for (const [dict, re] of [[ur, /کندھ/], [roman, /kandh/i]] as const) {
      const offenders = flat(dict).filter(([key, text]) => re.test(text) && !SHOULDER_KEYS.has(key)).map(([key]) => key);
      expect(offenders).toEqual([]);
    }
  });
});
