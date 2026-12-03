import { SafeGuard } from '../../flow/SafeGuard';
import { ResultBody } from './result';

/** The same thread with the AI chat already chosen. Only reachable after the verdict SAFE (SafeGuard). */
export default function Assistant() {
  return (
    <SafeGuard routineOnly>
      <ResultBody initial="ai" />
    </SafeGuard>
  );
}
