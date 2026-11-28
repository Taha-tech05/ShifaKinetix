import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IntakeStore, SqlDatabase } from '../src/storage/intakeStore';
import { SafetySession, safetySnapshot } from '../src/gate/safetySession';
import { runNarrowing } from '../src/flow/intake';
import { REGION_KEYS, REGIONS, regionIdFor } from '../src/regions/registry';
import { mapOf } from '../src/regions/maps';
import { narrowingInputFrom, useSession } from '../src/store/session';
import { lowRiskAnswers } from '../__tests__/support/safetyAnswers';
import { onlyEnabled } from '../__tests__/support/regions';

// Resumed intakes: a saved intake for a region that is not enabled can never resume into a SAFE or narrowing state.
const { DatabaseSync } = createRequire(__filename)('node:sqlite') as typeof import('node:sqlite');
let db: InstanceType<typeof DatabaseSync>;
let store: IntakeStore;
onlyEnabled('shoulder'); // resume is tested with every other region switched off
const DISABLED = REGION_KEYS.filter((k) => !REGIONS[k].enabled).map((k) => (REGIONS[k].sided ? regionIdFor(k, 'right') : k));

beforeEach(async () => {
  useSession.getState().reset();
  db = new DatabaseSync(join(mkdtempSync(join(tmpdir(), 'shifakinetix-region-')), 'intake.db'));
  const adapter: SqlDatabase = {
    execAsync: async (sql) => { db.exec(sql); },
    runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
    getAllAsync: async <T>(sql: string, ...params: (string | number | null)[]) => db.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T>(sql: string, ...params: (string | number | null)[]) => (db.prepare(sql).get(...params) as T) ?? null,
    withExclusiveTransactionAsync: async (task) => {
      db.exec('BEGIN IMMEDIATE');
      try { await task(adapter); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  store = new IntakeStore(adapter);
  await store.initialize();
});
afterEach(() => db.close());

async function saveShoulderIntake() {
  useSession.getState().setMode('region');
  useSession.getState().setSelection({ regionId: 'shoulder_right', subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
  const session = new SafetySession(store);
  await session.start('resume-me');
  for (const a of lowRiskAnswers()) await session.save(a);
  expect((await session.checkpoint()).verdict).toBe('SAFE');
  session.dispose();
  return safetySnapshot(useSession.getState());
}

test.each(DISABLED)('an intake saved for region %p does not resume, and leaves no SAFE and no narrowing behind', async (regionId) => {
  const saved = await saveShoulderIntake();
  // the saved context is rewritten as if the intake had been made for another region
  await store.saveContext('resume-me', { ...saved, selection: { ...saved.selection!, regionId } });
  useSession.getState().reset();

  const resumed = new SafetySession(store);
  await expect(resumed.resumeLatest()).rejects.toThrow();
  const s = useSession.getState();
  expect(s.gateVerdict).not.toBe('SAFE');
  expect(s.selection?.regionId ?? null).not.toBe(regionId);
  expect(narrowingInputFrom(s)).toBeNull();
  expect(runNarrowing({ ...s, gateVerdict: 'SAFE', selection: { ...saved.selection!, regionId } })).toBeNull();
  resumed.dispose();
});

test('the shoulder intake still resumes to SAFE (unchanged behaviour)', async () => {
  await saveShoulderIntake();
  useSession.getState().reset();
  const resumed = new SafetySession(store);
  expect((await resumed.resumeLatest()).verdict).toBe('SAFE');
  expect(useSession.getState().selection?.regionId).toBe('shoulder_right');
  expect(narrowingInputFrom(useSession.getState())).not.toBeNull();
  resumed.dispose();
});

// The resume guard: an intake of a region that is not enabled stays on the phone but never blocks resuming an older enabled one.
test('a newer intake of a region that is not enabled does not hide an older shoulder intake', async () => {
  await saveShoulderIntake();
  await store.createIntake('newer-knee', 'knee'); // saved after the shoulder one, so it is the newest row
  expect(await store.latestIntake()).toBe('newer-knee'); // upload still sees it
  expect(await store.latestResumableIntake()).toBe('resume-me'); // resume skips it
  useSession.getState().reset();
  const resumed = new SafetySession(store);
  expect((await resumed.resumeLatest()).verdict).toBe('SAFE');
  expect(useSession.getState().selection?.regionId).toBe('shoulder_right');
  resumed.dispose();
});

test('with only intakes of regions that are not enabled there is nothing to resume, and nothing is deleted', async () => {
  for (const key of REGION_KEYS.filter((k) => !REGIONS[k].enabled)) await store.createIntake(`only-${key}`, key);
  expect(await store.latestResumableIntake()).toBeNull();
  const resumed = new SafetySession(store);
  await expect(resumed.resumeLatest()).rejects.toThrow('There is no saved safety intake.');
  resumed.dispose();
  expect(await store.latestIntake()).not.toBeNull(); // still on the phone
});

test('an unregistered region name is never resumable, and a row with no region is the shoulder', async () => {
  await store.createIntake('typo', 'shoulde');
  expect(await store.latestResumableIntake()).toBeNull();
  await store.createIntake('old-row'); // no region recorded: the shoulder, as before the column existed
  expect(await store.latestResumableIntake()).toBe('old-row');
});

test('a new intake cannot start without a chosen, enabled region', async () => {
  useSession.getState().setMode('region');
  const session = new SafetySession(store);
  await expect(session.start('no-selection')).rejects.toThrow(); // no selection
  useSession.getState().setSelection({ regionId: 'knee_left', subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
  await expect(session.start('knee-start')).rejects.toThrow(); // a region that is not enabled
  expect(await store.latestIntake()).toBeNull(); // neither left an intake behind
  session.dispose();
});

// Item B: for a region that IS enabled, a sub-region must be in that region's own map. Enabled here only for the test, then put back.
describe('the sub-region of a saved intake must be in its own region\'s map', () => {
  const was = REGIONS.knee.enabled;
  beforeEach(() => { REGIONS.knee.enabled = true; useSession.getState().reset(); });
  afterEach(() => { REGIONS.knee.enabled = was; });

  const select = (subRegionId: string) => {
    useSession.getState().setMode('region');
    useSession.getState().setSelection({ regionId: 'knee_left', subRegionId, point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
  };

  test('a knee place from the knee map is accepted', async () => {
    select(mapOf('knee').subRegions[0].id);
    const session = new SafetySession(store);
    await session.start('knee-ok');
    expect(await store.latestIntake()).toBe('knee-ok');
    session.dispose();
  });

  test.each(['front', 'top', 'scapular', 'typo', ''])('%p (a shoulder place, or not a place) is refused and leaves no intake', async (sub) => {
    select(sub);
    const session = new SafetySession(store);
    await expect(session.start('knee-bad')).rejects.toThrow('Invalid saved intake.');
    expect(await store.latestIntake()).toBeNull();
    session.dispose();
  });

  test('a saved knee intake whose sub-region was changed to a shoulder one does not resume', async () => {
    select(mapOf('knee').subRegions[0].id);
    const session = new SafetySession(store);
    await session.start('knee-saved');
    session.dispose();
    const saved = safetySnapshot(useSession.getState());
    await store.saveContext('knee-saved', { ...saved, selection: { ...saved.selection!, subRegionId: 'front' } });
    useSession.getState().reset();
    const resumed = new SafetySession(store);
    await expect(resumed.resumeLatest()).rejects.toThrow('Invalid saved intake.');
    expect(useSession.getState().selection).toBeNull();
    resumed.dispose();
  });
});
