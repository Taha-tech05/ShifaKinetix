import { SafeGuard } from '../../flow/SafeGuard';
import { ResultBody } from './result';

/** The same thread as the result: the report as the bot's messages, then its question "AI chat or doctor?". */
export default function Choice() {
  return (
    <SafeGuard routineOnly>
      <ResultBody />
    </SafeGuard>
  );
}
