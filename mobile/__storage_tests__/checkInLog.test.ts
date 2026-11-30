// The check-in log on a real SQLite engine: append-only, and its stops come back after a restart.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearCheckInStops, useCheckInStops } from '../src/server/checkInStops';
import { restoreCheckInStops } from '../src/storage/nativeStore';
import { openDatabase } from './sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: async () => { throw new Error('not used'); } }));

let directory: string;
let open: ReturnType<typeof openDatabase>[] = [];
const database = async () => {
  const d = openDatabase(join(directory, 'intake.db'));
  open.push(d);
  await d.store.initialize();
  return d;
};
const record = (verdict: 'RED_FLAG' | 'CLARIFY') => ({ checkInId: 'c1', from: 'phone' as const, verdict, level: null, firedRules: [], answers: [] });

beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'checkin-')); open = []; clearCheckInStops(); });
afterEach(() => { for (const d of open) { try { d.db.close(); } catch { /* already closed */ } } rmSync(directory, { recursive: true, force: true }); });

test('a logged stop is back in force after a restart, also for an assessment this phone never saved', async () => {
  const first = await database();
  await first.store.logCheckInStop('from-my-care', record('RED_FLAG'));
  await first.store.logCheckInStop('from-my-care', record('CLARIFY'));
  await first.store.logCheckInStop('another', record('CLARIFY'));
  first.db.close();
  clearCheckInStops();
  const second = await database();
  await restoreCheckInStops(second.store);
  expect(useCheckInStops.getState().stops['from-my-care']?.verdict).toBe('RED_FLAG');
  expect(useCheckInStops.getState().stops.another?.verdict).toBe('CLARIFY');
});

test('the log is append-only and queues nothing for upload', async () => {
  const d = await database();
  await d.store.logCheckInStop('a-1', record('RED_FLAG'));
  expect(() => d.db.exec('DELETE FROM intake_checkin_log')).toThrow(/append-only/);
  expect(() => d.db.exec("UPDATE intake_checkin_log SET payload = '{}'")).toThrow(/append-only/);
  expect(await d.store.pending()).toEqual([]);
});

test('a row that cannot be read still stops', async () => {
  const d = await database();
  d.db.prepare('INSERT INTO intake_checkin_log (intake_id, payload) VALUES (?, ?)').run('a-1', 'not json');
  await restoreCheckInStops(d.store);
  expect(useCheckInStops.getState().stops['a-1']?.verdict).toBe('CLARIFY');
});
