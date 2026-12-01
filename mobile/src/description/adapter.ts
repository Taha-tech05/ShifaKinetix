// FIXTURE. The server has no description route yet (docs/pending.md SD-8). Nothing is sent anywhere, and it never says it was.
// A real sender replaces this one; before that, the consent wording and CONSENT_VERSION (contract.ts) must change.
import type { DescriptionSender } from './contract';

export const descriptionSender: DescriptionSender = {
  send: async () => ({ status: 'not_sent' }),
};
