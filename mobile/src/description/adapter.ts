// Raw text is sent only after the local hold check and an explicit, versioned consent. Server errors never include the text.
import type { DescriptionSender } from './contract';

export const descriptionSender: DescriptionSender = {
  send: async (api, intakeId, description) => {
    try {
      if (description.language !== 'en') return { status: 'not_sent' };
      await api.saveDescription(intakeId, description.rawText, 'en', description.consent.version, description.consent.agreedAt);
      return { status: 'acknowledged' };
    } catch { return { status: 'not_sent' }; }
  },
  delete: (api, intakeId) => api.deleteDescription(intakeId),
};
