// Every place that takes typed words calls this FIRST, before anything is sent: the phone's phrase check, and a hold on each
// fixed question it opens. The words are never stored: the log keeps their length and a hash.
import { bankFor } from '../gate/evaluate';
import { regionKeyOf } from '../regions/registry';
import { addHolds, UNMAPPED } from './holds';
import { detect } from './localDetector';

export interface Screened {
  /** False: the words could NOT be checked. That is never "no danger". */
  checked: boolean;
  /** Fixed questions to ask now. */
  opened: string[];
  /** A hit with no question the patient can tap: the fixed "see a doctor now" applies. */
  unmapped: boolean;
}

export function screenTyped(intakeId: string | null, regionId: string | null | undefined, text: string): Screened {
  const region = regionKeyOf(regionId);
  const hits = detect(text, region);
  if (hits === null) return { checked: false, opened: [], unmapped: false };
  // A question the app can fill in by itself would be "answered" without a tap, so it cannot hold: it counts as unmapped.
  const tappable = (id: string) => {
    const q = bankFor(region)?.questions.find((x) => x.questionId === id) as (undefined | { prefillFrom?: unknown });
    return !!q && !q.prefillFrom;
  };
  const opened = hits.map((h) => h.questionId).filter(tappable);
  const unmapped = opened.length < hits.length;
  const held = [...opened, ...(unmapped ? [UNMAPPED] : [])];
  if (intakeId && held.length > 0) {
    addHolds(intakeId, held); // at once, before anything is awaited
    void log(intakeId, held, text);
  }
  return { checked: true, opened, unmapped };
}

async function log(intakeId: string, questionIds: string[], text: string): Promise<void> {
  try {
    const store = await (await import('../storage/nativeStore')).openIntakeStore();
    let hash = '';
    try {
      const crypto = await import('expo-crypto');
      hash = await crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, text);
    } catch { hash = ''; }
    await store.logTypedHold(intakeId, questionIds, hash, text.length);
  } catch { /* the hold stays in memory for this run; the questions are still asked */ }
}
