import { openDatabaseAsync } from 'expo-sqlite';
import { addHolds } from '../description/holds';
import { recordCheckInStop } from '../server/checkInStops';
import { IntakeStore } from './intakeStore';

/** Puts the logged check-in stops back in force. A row that cannot be read still stops (never read as safe). */
export async function restoreCheckInStops(store: Pick<IntakeStore, 'checkInLog'>): Promise<void> {
  for (const row of await store.checkInLog()) {
    let verdict: 'RED_FLAG' | 'CLARIFY' = 'CLARIFY';
    let level: 'EMERGENCY' | 'URGENT' | 'SOON' | 'ROUTINE' | null = null;
    try {
      const saved = JSON.parse(row.payload) as { verdict?: unknown; level?: typeof level };
      if (saved.verdict === 'RED_FLAG') verdict = 'RED_FLAG';
      level = saved.level ?? null;
    } catch { /* kept as unclear */ }
    recordCheckInStop(row.intake_id, { verdict, level });
  }
}

/** Puts the open typed-text holds back in force. */
export async function restoreTypedHolds(store: Pick<IntakeStore, 'openTypedHolds'>): Promise<void> {
  for (const hold of await store.openTypedHolds()) addHolds(hold.intakeId, [hold.questionId]);
}

let current: Promise<IntakeStore> | undefined;
export function openIntakeStore(): Promise<IntakeStore> {
  if (!current) {
    current = (async () => {
      const db = await openDatabaseAsync('shifakinetix-intake.db');
      const store = new IntakeStore(db);
      await store.initialize();
      // before anyone gets the store: the safety session waits for it, so no protected screen opens ahead of a stop
      await restoreCheckInStops(store);
      await restoreTypedHolds(store);
      return store;
    })().catch((error) => { current = undefined; throw error; });
  }
  return current;
}
