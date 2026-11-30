// FIXTURE. Nothing is sent anywhere, and it never says it was. Replace when the server route exists (docs/pending.md SD-3).
import type { HandoffAdapter } from './contract';

export const handoffAdapter: HandoffAdapter = {
  sendAssessment: async () => ({ status: 'not_sent' }),
};
