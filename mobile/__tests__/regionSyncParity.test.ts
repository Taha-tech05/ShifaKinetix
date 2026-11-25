import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BANKS } from '../src/gate/evaluate';
import { SYNCABLE_REGIONS } from '../src/storage/intakeStore';

// A region may be uploaded only if the SERVER has its bank, at the same content version. The server loads shared/questions_<region>.json
// (server/app/gate.py BANKS), so these files are the server's list. Draft, awaiting clinician review.
const shared = join(__dirname, '..', '..', 'shared');
const serverBanks = readdirSync(shared).filter((f) => /^questions_[a-z]+\.json$/.test(f) && f !== 'questions_universal.json')
  .map((f) => f.slice('questions_'.length, -'.json'.length));

test('the regions the phone uploads are the regions the server has a bank for', () => {
  expect([...SYNCABLE_REGIONS].sort()).toEqual([...serverBanks].sort());
});

test('each region\'s content version on the phone is the one the server will require', () => {
  for (const region of SYNCABLE_REGIONS) {
    const file = JSON.parse(readFileSync(join(shared, `questions_${region}.json`), 'utf8')) as { contentVersion: string };
    expect(BANKS[region].contentVersion).toBe(file.contentVersion);
  }
});
