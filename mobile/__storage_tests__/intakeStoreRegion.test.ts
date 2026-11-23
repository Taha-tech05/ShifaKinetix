import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import kneeCases from '../../shared/gate_test_cases_knee.json';
import { IntakeStore, SqlDatabase } from '../src/storage/intakeStore';
import { SafetyAnswer as Answer, GateOutput } from '../src/gate/evaluate';
import { lowRiskAnswers } from '../__tests__/support/safetyAnswers';
import { SafetySession } from '../src/gate/safetySession';
import { useSession } from '../src/store/session';

// The intake store judges an intake under ITS region's bank, read from the intake's own saved context.
// A real SQLite engine; Node 22 test job only. Draft, awaiting clinician review.
const { DatabaseSync } = createRequire(__filename)('node:sqlite') as typeof import('node:sqlite');
let directory: string;
let db: InstanceType<typeof DatabaseSync>;
let store: IntakeStore;
const UNSUPPORTED = 'REGION_UNSUPPORTED';

function adapter(): SqlDatabase {
  const a: SqlDatabase = {
    execAsync: async (sql) => { db.exec(sql); },
    runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
    getAllAsync: async <T>(sql: string, ...params: (string | number | null)[]) => db.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T>(sql: string, ...params: (string | number | null)[]) => (db.prepare(sql).get(...params) as T) ?? null,
    withExclusiveTransactionAsync: async (task) => {
      db.exec('BEGIN IMMEDIATE');
      try { await task(a); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  return a;
}
beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'shifakinetix-region-'));
  db = new DatabaseSync(join(directory, 'intake.db'));
  store = new IntakeStore(adapter());
  await store.initialize();
  await store.createIntake('i');
});
afterEach(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });

/** Pretend the app saved a context with this region id (the store only reads selection.regionId from it). */
function recordRegion(regionId: unknown) {
  db.prepare('INSERT OR REPLACE INTO intake_context VALUES (?, ?)').run('i', JSON.stringify({ selection: { regionId } }));
}
const ruleIds = (gate: GateOutput) => gate.firedRules.map((r) => r.ruleId);

test('an intake with no saved context is a legacy shoulder intake, as before', async () => {
  expect(await store.region('i')).toBe('shoulder');
  for (const a of lowRiskAnswers()) await store.saveAnswer('i', a);
  expect((await store.savedGate('i')).verdict).toBe('SAFE');
});

test('a saved shoulder region id is judged under the shoulder bank', async () => {
  recordRegion('shoulder_right');
  expect(await store.region('i')).toBe('shoulder');
  for (const a of lowRiskAnswers()) await store.saveAnswer('i', a);
  expect((await store.savedGate('i')).verdict).toBe('SAFE');
});

test('a registered other region is judged under its own bank, not the shoulder\'s', async () => {
  recordRegion('knee_left');
  const safe = (kneeCases.cases as { answers: Answer[]; expectedOutput: GateOutput }[]).find((c) => c.expectedOutput.verdict === 'SAFE')!;
  for (const a of safe.answers) await store.saveAnswer('i', a);
  expect(await store.region('i')).toBe('knee');
  expect((await store.savedGate('i')).verdict).toBe('SAFE');
  await expect(store.savedGate('i', 'shoulder')).rejects.toThrow('invalid'); // the same answers under the wrong bank: never SAFE
});

test.each(['hand_left', 'constructor_x', '_left', 5, {}])('region id %p is not registered: the gate fails closed, never SAFE', async (regionId) => {
  recordRegion(regionId);
  const gate = await store.savedGate('i');
  expect(gate.verdict).toBe('RED_FLAG');
  expect(ruleIds(gate)).toEqual([UNSUPPORTED]);
  await expect(store.answers('i')).rejects.toThrow('No safety questions for this region');
});

test('an unreadable saved context fails closed instead of falling back to the shoulder', async () => {
  db.prepare('INSERT OR REPLACE INTO intake_context VALUES (?, ?)').run('i', '{not json');
  expect(ruleIds(await store.savedGate('i'))).toEqual([UNSUPPORTED]);
});

test('an answer is only saved if it belongs to the intake\'s region', async () => {
  recordRegion('knee_left');
  await expect(store.saveAnswer('i', { questionId: 'unable', type: 'yesno', state: 'answered', value: false }))
    .rejects.toThrow('Invalid answer');                       // a shoulder question in a knee intake
  recordRegion('hand_left');
  await expect(store.saveAnswer('i', lowRiskAnswers()[0])).rejects.toThrow('Invalid answer'); // no bank at all
});

test('a region passed explicitly wins over the saved one', async () => {
  recordRegion('knee_left');
  expect(ruleIds(await store.savedGate('i', 'hand'))).toEqual([UNSUPPORTED]);
  expect(ruleIds(await store.savedGate('i', undefined))).toEqual([UNSUPPORTED]); // explicit undefined is not "the shoulder"
});

// ---------------------------------------------------------------- resuming a saved intake (safetySession.readContext)

function savedContext(regionId: string, subRegionId = 'front') {
  return { mode: 'region', selection: { regionId, subRegionId, layer: 'muscle', point: { x: 0, y: 1, z: 0 }, hitStructure: null },
    answers: [], movementResults: [], reaskDone: false };
}
function saveContextRow(context: unknown) {
  db.prepare('INSERT OR REPLACE INTO intake_context VALUES (?, ?)').run('i', JSON.stringify(context));
}

test('a saved intake for a region that is not enabled is refused on resume (fail closed), whatever its bank', async () => {
  useSession.getState().reset();
  for (const regionId of ['knee_left', 'lumbar', 'hand_left', 'shoulder_right_top']) {
    saveContextRow(savedContext(regionId));
    await expect(new SafetySession(store).resumeLatest()).rejects.toThrow('Invalid saved intake');
  }
});

test('a saved shoulder intake still resumes, and a bad shoulder sub-region is still refused', async () => {
  useSession.getState().reset();
  saveContextRow(savedContext('shoulder_right', 'top'));
  await expect(new SafetySession(store).resumeLatest()).resolves.toMatchObject({ verdict: 'CLARIFY' });
  useSession.getState().reset();
  saveContextRow(savedContext('shoulder_right', 'knee_cap'));
  await expect(new SafetySession(store).resumeLatest()).rejects.toThrow('Invalid saved intake');
});

test('resuming for a different location says so without naming a body part', async () => {
  useSession.getState().reset();
  saveContextRow(savedContext('shoulder_right', 'top'));
  useSession.getState().setSelection({ regionId: 'shoulder_left', subRegionId: 'top', layer: 'muscle',
    point: { x: 0, y: 1, z: 0 }, hitStructure: null });
  await expect(new SafetySession(store).resumeLatest()).rejects.toThrow('different body location');
});
