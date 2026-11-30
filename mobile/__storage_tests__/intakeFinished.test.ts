import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IntakeStore, SqlDatabase } from '../src/storage/intakeStore';
import { SafetyAnswer as Answer } from '../src/gate/evaluate';
import type { SavedContext } from '../src/storage/syncContext';
import { SafetySession } from '../src/gate/safetySession';
import { markAssessmentFinished } from '../src/server/uploadAssessment';
import { useSession } from '../src/store/session';
import { lowRiskAnswers } from '../__tests__/support/safetyAnswers';

// "Assessment finished" is stored on its own, apart from "upload queue empty" (TA-6a). A real SQLite engine; Node 22 test job only.
const { DatabaseSync } = createRequire(__filename)('node:sqlite') as typeof import('node:sqlite');
let directory: string;
let db: InstanceType<typeof DatabaseSync>;
let store: IntakeStore;
const answer: Answer = { questionId: 'unable', type: 'yesno', state: 'answered', value: false };
const context: SavedContext = { mode: 'region', reaskDone: false, answers: [], movementResults: [], history: [], narrowingTrail: [],
  selection: { regionId: 'shoulder_right', subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null } };
const gate = { verdict: 'SAFE', firedRules: [] } as never;

async function open() {
  db = new DatabaseSync(join(directory, 'intake.db'));
  const adapter: SqlDatabase = {
    execAsync: async (sql) => { db.exec(sql); },
    runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
    getAllAsync: async <T>(sql: string, ...params: (string | number | null)[]) => db.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T>(sql: string, ...params: (string | number | null)[]) => (db.prepare(sql).get(...params) as T) ?? null,
    withExclusiveTransactionAsync: async (task) => {
      db.exec('BEGIN IMMEDIATE');
      try { await task(adapter); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  store = new IntakeStore(adapter);
  await store.initialize();
}
const drain = (id: string) => store.syncOrdered(id, 'who', async () => undefined);

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'shifakinetix-finished-'));
  await open();
  await store.createIntake('one');
  await store.saveAnswer('one', answer, context);
});
afterEach(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });

test('an empty upload queue does not make an assessment finished', async () => {
  expect(await drain('one')).toEqual(expect.objectContaining({ remaining: 0 }));
  expect(await store.isFinished('one')).toBe(false);
});

test('finished is stored apart from the queue, and survives an app restart', async () => {
  await store.markFinished('one');
  expect((await store.pending('one')).length).toBeGreaterThan(0);
  expect(await store.isFinished('one')).toBe(true);
  db.close();
  await open();
  expect(await store.isFinished('one')).toBe(true);
});

test('saving any safety answer, the same value included, makes it unfinished again', async () => {
  await store.markFinished('one');
  await store.saveAnswer('one', answer, context);
  expect(await store.isFinished('one')).toBe(false);
});

test('a refused answer changes nothing', async () => {
  await store.markFinished('one');
  await expect(store.saveAnswer('one', { ...answer, questionId: 'not_a_question' }, context)).rejects.toThrow('Invalid answer');
  expect(await store.isFinished('one')).toBe(true);
});

test('changed evidence (a movement result) makes it unfinished again', async () => {
  await store.markFinished('one');
  await store.saveContext('one', { ...context, movementResults: [{ movementId: 'forward_raise', painful: true, weak: false, unableToDo: false, state: 'answered' }] as never });
  expect(await store.isFinished('one')).toBe(false);
});

test('the same context, or only the phone gate summary changing, keeps it finished', async () => {
  await store.markFinished('one');
  await store.saveContext('one', context);
  await store.saveContext('one', context, gate); // a re-check on an end screen adds the gate summary
  await store.saveContext('one', context); // and a save without it removes it again
  expect(await store.isFinished('one')).toBe(true);
});

test('finished belongs to one assessment, and an assessment that does not exist is never finished', async () => {
  await store.createIntake('two');
  await store.markFinished('one');
  await store.markFinished('one');
  await store.markFinished('missing');
  expect(await store.isFinished('two')).toBe(false);
  expect(await store.isFinished('missing')).toBe(false);
  expect(await store.isFinished('one')).toBe(true);
});

test('with the real safety session: the re-checks of an end screen keep it finished, and a changed answer reopens it', async () => {
  useSession.getState().reset();
  useSession.getState().setMode('region');
  useSession.getState().setSelection(context.selection!);
  const session = new SafetySession(store);
  try {
    await session.start('live');
    const lowRisk = lowRiskAnswers();
    for (const a of lowRisk) await session.save(a);
    await drain('live');
    expect(await store.isFinished('live')).toBe(false); // everything sent, nothing finished
    await markAssessmentFinished({ openSession: async () => session, openStore: async () => store });
    await session.checkpoint(); // the stop notice, the safe guard and the upload each check again
    await session.checkpoint();
    expect(await store.isFinished('live')).toBe(true);
    await session.save(lowRisk[0]); // the patient reviews an answer
    expect(await store.isFinished('live')).toBe(false);
  } finally { session.dispose(); useSession.getState().reset(); }
});
