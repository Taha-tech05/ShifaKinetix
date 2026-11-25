import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import kneeCases from '../../shared/gate_test_cases_knee.json';
import { IntakeStore, SqlDatabase, SYNCABLE_REGIONS, UNRECOGNISED_REGION_MESSAGE } from '../src/storage/intakeStore';
import { SafetyAnswer as Answer, BANKS, CONTENT_VERSION, GateOutput } from '../src/gate/evaluate';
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

// ---------------------------------------------------------------- a new intake keeps its own region (Taha, point 1)

const kneeSafe = () => (kneeCases.cases as { answers: Answer[]; expectedOutput: GateOutput }[]).find((c) => c.expectedOutput.verdict === 'SAFE')!.answers;
const regionRow = (id: string) => (db.prepare('SELECT region FROM intake_sessions WHERE id = ?').get(id) as { region: string | null }).region;

test('a new intake stores its region when it is created', async () => {
  await store.createIntake('k', 'knee');
  await store.createIntake('plain');                       // no region given: an old-style row
  expect(regionRow('k')).toBe('knee');
  expect(regionRow('plain')).toBeNull();
  expect(await store.storedRegion('k')).toBe('knee');
});

test('a knee intake that LOSES its saved context is still judged under the knee bank, never the shoulder', async () => {
  await store.createIntake('k', 'knee');
  recordRegion('knee_left');
  for (const a of kneeSafe()) await store.saveAnswer('k', a);
  db.prepare('DELETE FROM intake_context WHERE intake_id = ?').run('k');          // the context is gone
  expect(await store.region('k')).toBe('knee');
  expect((await store.savedGate('k')).verdict).toBe('SAFE');                    // judged by the knee bank
  expect((await store.answers('k')).length).toBeGreaterThan(5);                 // and its answers are still valid
});

test('an OLD row with no stored region and no context still falls back to the shoulder (legacy data only)', async () => {
  await store.createIntake('old');
  expect(await store.region('old')).toBe('shoulder');
});

test('a context that names a different region than the stored one fails closed', async () => {
  await store.createIntake('k', 'knee');
  db.prepare('INSERT OR REPLACE INTO intake_context VALUES (?, ?)').run('k', JSON.stringify({ selection: { regionId: 'shoulder_right' } }));
  expect(await store.region('k')).toBe('');
  expect(ruleIds(await store.savedGate('k'))).toEqual([UNSUPPORTED]);
});

test('a context with no selection does not contradict the stored region', async () => {
  await store.createIntake('k', 'knee');
  db.prepare('INSERT OR REPLACE INTO intake_context VALUES (?, ?)').run('k', JSON.stringify({ selection: null }));
  expect(await store.region('k')).toBe('knee');
});

test('saving an answer with a context for another region than the stored one is refused', async () => {
  await store.createIntake('k', 'knee');
  const shoulderContext = { mode: 'region', selection: { regionId: 'shoulder_right', subRegionId: 'top', layer: 'muscle',
    point: { x: 0, y: 1, z: 0 }, hitStructure: null }, answers: [], movementResults: [], reaskDone: false };
  await expect(store.saveAnswer('k', kneeSafe()[0], shoulderContext as never)).rejects.toThrow('different body region');
});

test('starting a safety session stores the selected region on the new intake', async () => {
  useSession.getState().reset();
  useSession.getState().setMode('region');
  useSession.getState().setSelection({ regionId: 'shoulder_left', subRegionId: 'front', point: { x: 0, y: 1, z: 0 },
    layer: 'muscle', hitStructure: null });
  await new SafetySession(store).start('started');
  expect(regionRow('started')).toBe('shoulder');
});

test('a database made before the region column existed is upgraded and keeps its rows', async () => {
  db.close();
  directory = mkdtempSync(join(tmpdir(), 'shifakinetix-old-'));
  db = new DatabaseSync(join(directory, 'old.db'));
  db.exec(`CREATE TABLE intake_sessions (id TEXT PRIMARY KEY, content_version TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));`);
  db.prepare('INSERT INTO intake_sessions (id, content_version) VALUES (?, ?)').run('legacy', 'shoulder-3');
  store = new IntakeStore(adapter());
  await store.initialize();
  expect((db.prepare('PRAGMA table_info(intake_sessions)').all() as { name: string }[]).some((c) => c.name === 'region')).toBe(true);
  expect(regionRow('legacy')).toBeNull();
  await store.initialize();                                  // running it twice is harmless
});

// ---------------------------------------------------------------- the queue says why it did not upload (Taha, point 3)

test('every region with a bank is syncable, and nothing else', () => {
  expect([...SYNCABLE_REGIONS].sort()).toEqual(Object.keys(BANKS).sort());
});

test('a non-shoulder intake uploads with its region on every event, answers and context alike', async () => {
  await store.createIntake('k', 'knee');
  for (const a of kneeSafe()) await store.saveAnswer('k', a);
  const before = (await store.pending('k')).length;
  expect(before).toBeGreaterThan(0);
  const sent: Record<string, unknown>[] = [];
  const result = await store.syncOrdered('k', 'who', async (event) => { sent.push(event as unknown as Record<string, unknown>); });
  expect(result).toEqual({ sent: before, remaining: 0 });
  expect(sent.every((e) => e.region === 'knee' && e.contentVersion === BANKS.knee.contentVersion)).toBe(true);
});

test('a failed upload of a non-shoulder intake keeps every event queued', async () => {
  await store.createIntake('k', 'knee');
  for (const a of kneeSafe()) await store.saveAnswer('k', a);
  const before = (await store.pending('k')).length;
  await expect(store.syncOrdered('k', 'who', async () => { throw new Error('REGION_MISMATCH'); })).rejects.toThrow('REGION_MISMATCH');
  expect((await store.pending('k')).length).toBe(before);                      // data retained
});

test('an intake whose region is not recognised is not uploaded either, with its own message', async () => {
  await store.createIntake('odd', 'hand');
  const send = jest.fn();
  await expect(store.syncOrdered('odd', 'who', send)).rejects.toThrow(UNRECOGNISED_REGION_MESSAGE);
  expect(send).not.toHaveBeenCalled();
});

test('a shoulder intake still uploads as before', async () => {
  await store.createIntake('s', 'shoulder');
  for (const a of lowRiskAnswers()) await store.saveAnswer('s', a);
  const send = jest.fn(async () => undefined);
  const result = await store.syncOrdered('s', 'who', send);
  expect(result.remaining).toBe(0);
  expect(send).toHaveBeenCalled();
  for (const [event] of send.mock.calls as unknown as [Record<string, unknown>][]) expect(event).not.toHaveProperty('region'); // absent means the shoulder
});

// ---------------------------------------------------------------- each region has its own cached content and version

const versionRow = (id: string) => (db.prepare('SELECT content_version FROM intake_sessions WHERE id = ?').get(id) as { content_version: string }).content_version;

test('the cache holds one verified row per bank, and each region reads its own', async () => {
  const rows = db.prepare('SELECT version FROM intake_content').all() as { version: string }[];
  expect(new Set(rows.map((r) => r.version))).toEqual(new Set([CONTENT_VERSION, ...Object.values(BANKS).map((b) => b.contentVersion)]));
  for (const region of Object.keys(BANKS)) {
    const questions = await store.cachedQuestions(region);
    expect(questions.map((q) => q.questionId)).toEqual(BANKS[region].questions.map((q) => q.questionId));
  }
  expect((await store.cachedQuestions()).map((q) => q.questionId)).toEqual(BANKS.shoulder.questions.map((q) => q.questionId));
});

test('a region with no bank has no cached questions', async () => {
  await expect(store.cachedQuestions('hand')).rejects.toThrow('No safety questions for this region');
});

test('altered cached content of a region is refused, and only that region is affected', async () => {
  db.prepare('UPDATE intake_content SET questions_json = ? WHERE version = ?').run('{"questions":[]}', BANKS.knee.contentVersion);
  await expect(store.cachedQuestions('knee')).rejects.toThrow('Safety content is unavailable');
  await expect(store.cachedQuestions('lumbar')).resolves.toBeDefined();
  await store.createIntake('k', 'knee');
  await expect(store.savedGate('k')).rejects.toThrow('Safety content is unavailable');   // a knee intake is not judged on tampered content
  for (const a of lowRiskAnswers()) await store.saveAnswer('i', a);
  expect((await store.savedGate('i')).verdict).toBe('SAFE');                              // the shoulder is untouched
});

test('a new intake is stamped with the content version of its own region', async () => {
  await store.createIntake('k', 'knee');
  await store.createIntake('l', 'lumbar');
  await store.createIntake('s', 'shoulder');
  await store.createIntake('old');
  expect(versionRow('k')).toBe(BANKS.knee.contentVersion);
  expect(versionRow('l')).toBe(BANKS.lumbar.contentVersion);
  expect(versionRow('s')).toBe(CONTENT_VERSION);
  expect(versionRow('old')).toBe(CONTENT_VERSION);
});

test('an intake whose stored version is not the current one of its own region is not judged (old content is never resumed)', async () => {
  await store.createIntake('k', 'knee');
  db.prepare('UPDATE intake_sessions SET content_version = ? WHERE id = ?').run('knee-0', 'k');
  await expect(store.answers('k')).rejects.toThrow('Start a new intake');
  await expect(store.saveAnswer('k', kneeSafe()[0])).rejects.toThrow('Start a new intake');
  db.prepare('UPDATE intake_sessions SET content_version = ? WHERE id = ?').run(CONTENT_VERSION, 'k');   // the shoulder's version on a knee intake
  await expect(store.answers('k')).rejects.toThrow('Start a new intake');
});

test('the latest intake can be a non-shoulder one, and an old-version intake is skipped', async () => {
  await store.createIntake('older', 'shoulder');
  await store.createIntake('newest', 'knee');
  expect(await store.latestIntake()).toBe('newest');
  db.prepare('UPDATE intake_sessions SET content_version = ? WHERE id = ?').run('knee-0', 'newest');
  expect(await store.latestIntake()).toBe('older');   // the newest VALID one: 'newest' is skipped, 'i' (made first) is older
});

test('queued events of a knee intake carry the knee content version', async () => {
  await store.createIntake('k', 'knee');
  for (const a of kneeSafe().slice(0, 3)) await store.saveAnswer('k', a);
  const versions = (await store.pending('k')).map((item) => JSON.parse(item.payload).contentVersion);
  expect(versions.length).toBeGreaterThan(0);
  expect(new Set(versions)).toEqual(new Set([BANKS.knee.contentVersion]));
});

test('a shoulder intake still queues events with the shoulder content version', async () => {
  for (const a of lowRiskAnswers().slice(0, 2)) await store.saveAnswer('i', a);
  expect(new Set((await store.pending('i')).map((item) => JSON.parse(item.payload).contentVersion))).toEqual(new Set([CONTENT_VERSION]));
});
