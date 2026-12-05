import { useCallback, useEffect, useState } from 'react';
import { disposePack, loadPack } from '../../screens/model3d/loadPack';
import type { LoadedPack } from '../../screens/model3d/loadPack';
import type { BodySex } from '../../regions/types';
import { useSession } from '../../store/session';
import { packFor } from './pack';

// One loaded pack per body model, shared by every screen that shows the 3D body (P5 and the result), so a 39 MB file is read and
// parsed once. It is released 15 seconds after the last screen stops using it.
type Entry = { promise: Promise<LoadedPack>; pack: LoadedPack | null; users: number; timer: ReturnType<typeof setTimeout> | null };
const shared: Partial<Record<BodySex, Entry>> = {};
const RELEASE_MS = 15000;

export type PackState = {
  status: 'loading' | 'ready' | 'failed';
  pack: LoadedPack | null;
  /** Starts the load again after a failure ("Reload 3D View"). Optional so stand-ins (tests) may leave it out. */
  reload?: () => void;
};

function acquire(sex: BodySex): Entry {
  let entry = shared[sex];
  if (!entry) {
    const { bin, meta } = packFor(sex);
    const made: Entry = { promise: loadPack(bin, meta), pack: null, users: 0, timer: null };
    made.promise.then((p) => (made.pack = p)).catch(() => {
      if (shared[sex] === made) delete shared[sex]; // allow a retry on the next visit
    });
    shared[sex] = made;
    entry = made;
  }
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  entry.users++;
  return entry;
}

function release(sex: BodySex, entry: Entry) {
  entry.users--;
  if (entry.users > 0) return;
  entry.timer = setTimeout(() => {
    if (shared[sex] === entry && entry.users === 0) {
      delete shared[sex];
      entry.promise.then(disposePack).catch(() => undefined);
    }
  }, RELEASE_MS);
}

/** Loads the lite pack of the body the patient chose (shared; male until one is chosen). `enabled` false skips loading and reports "failed". */
export function usePack(enabled = true): PackState {
  const sex: BodySex = useSession((s) => s.sex) ?? 'male';
  const [state, setState] = useState<Omit<PackState, 'reload'>>({ status: enabled ? 'loading' : 'failed', pack: null });
  // bumped by reload(): a failed load is dropped from the shared cache, so the next acquire reads the file again
  const [attempt, setAttempt] = useState(0);
  // a pack from before the screen was left may have been released (or be the other body), so switching back on or changing sex starts from "loading"
  const [was, setWas] = useState({ enabled, sex });
  if (was.enabled !== enabled || was.sex !== sex) {
    setWas({ enabled, sex });
    if (enabled) setState({ status: 'loading', pack: null });
  }
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const entry = acquire(sex);
    entry.promise
      .then((p) => !cancelled && setState({ status: 'ready', pack: p }))
      .catch(() => !cancelled && setState({ status: 'failed', pack: null }));
    return () => {
      cancelled = true;
      release(sex, entry);
    };
  }, [enabled, sex, attempt]);
  const reload = useCallback(() => {
    if (!enabled) return;
    setState({ status: 'loading', pack: null });
    setAttempt((a) => a + 1);
  }, [enabled]);
  return { ...state, reload };
}
