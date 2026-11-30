// The typed-text hold on a real SQLite engine: it survives a restart, only a later saved answer to that question releases it
// (the same value counts), and no typed word is stored.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addHolds, clearHolds, UNMAPPED, useHolds } from '../src/description/holds';
import type { SafetyAnswer } from '../src/gate/evaluate';
import { restoreTypedHolds } from '../src/storage/nativeStore';
import { openDatabase } from './sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: async () => { throw new Error('not used'); } }));

const answer = (questionId: string, value = false): SafetyAnswer => ({ questionId, type: 'yesno', state: 'answered', value });
let directory: string;
let open: ReturnType<typeof openDatabase>[] = [];
const database = async () => {
  const d = openDatabase(join(directory, 'intake.db'));
  open.push(d);
  await d.store.initialize();
  return d;
};
const restart = async () => {
  for (const d of open) { try { d.db.close(); } catch { /* closed */ } }
  open = [];
  clearHolds();
  const d = await database();
  await restoreTypedHolds(d.store);
  return d;
};
const held = () => useHolds.getState().holds['a-1'] ?? [];

beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'hold-')); open = []; clearHolds(); });
afterEach(() => { for (const d of open) { try { d.db.close(); } catch { /* closed */ } } rmSync(directory, { recursive: true, force: true }); });

test('a hold survives a restart, also when the question was answered BEFORE the words were typed', async () => {
  const d = await database();
  await d.store.createIntake('a-1');
  await d.store.saveAnswer('a-1', answer('unable'));
  await d.store.logTypedHold('a-1', ['unable'], 'hash', 12);
  await restart();
  expect(held()).toEqual(['unable']);
});

test('only a later answer to that question releases it, and the same value as before counts', async () => {
  const d = await database();
  await d.store.createIntake('a-1');
  await d.store.saveAnswer('a-1', answer('unable'));
  addHolds('a-1', ['unable']);
  await d.store.logTypedHold('a-1', ['unable'], 'hash', 12);
  await d.store.saveAnswer('a-1', answer('chest'));
  expect(held()).toEqual(['unable']);
  await restart();
  expect(held()).toEqual(['unable']);
  const again = open[0];
  await again.store.saveAnswer('a-1', answer('unable')); // the same tap as before
  expect(held()).toEqual([]);
  await restart();
  expect(held()).toEqual([]);
});

test('a hit with no question to tap is never released', async () => {
  const d = await database();
  await d.store.createIntake('a-1');
  await d.store.logTypedHold('a-1', [UNMAPPED], 'hash', 9);
  await d.store.saveAnswer('a-1', answer('unable'));
  await restart();
  expect(held()).toEqual([UNMAPPED]);
});

test('the log is append-only, queues nothing for upload, and keeps a length and a hash only', async () => {
  const d = await database();
  await d.store.createIntake('a-1');
  await d.store.logTypedHold('a-1', ['unable'], 'abc123', 21);
  expect(() => d.db.exec('DELETE FROM intake_typed_holds')).toThrow(/append-only/);
  expect(() => d.db.exec("UPDATE intake_typed_holds SET question_id = 'x'")).toThrow(/append-only/);
  expect(await d.store.pending()).toEqual([]);
  expect(Object.keys(d.db.prepare('SELECT * FROM intake_typed_holds').get() as object).sort())
    .toEqual(['after_event', 'id', 'intake_id', 'question_id', 'text_hash', 'text_length']);
});
