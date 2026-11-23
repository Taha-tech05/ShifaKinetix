import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IntakeStore, SqlDatabase } from '../src/storage/intakeStore';
import { SafetySession, safetySnapshot } from '../src/gate/safetySession';
import { runNarrowing } from '../src/flow/intake';
import { REGION_KEYS, REGIONS, regionIdFor } from '../src/regions/registry';
import { narrowingInputFrom, useSession } from '../src/store/session';
import { lowRiskAnswers } from '../__tests__/support/safetyAnswers';

// Resumed intakes: a saved intake for a region that is not enabled can never resume into a SAFE or narrowing state.
const { DatabaseSync } = createRequire(__filename)('node:sqlite') as typeof import('node:sqlite');
let db: InstanceType<typeof DatabaseSync>;
let store: IntakeStore;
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
