import { ensureUploadFinished } from '../src/server/autoUpload';
import type { ApiClient } from '../src/storage/apiClient';

const api = (call: jest.Mock) => ({ call }) as unknown as ApiClient;

describe('before the AI chat starts', () => {
  it('goes ahead when the server holds the assessment as complete', async () => {
    const call = jest.fn().mockResolvedValue({ completion: 'complete' });
    await expect(ensureUploadFinished(api(call), 'a', () => true)).resolves.toBe(true);
    expect(call).toHaveBeenCalledWith('GET', '/intakes/a/completion');
  });

  it('does not go ahead while the server still holds it as unfinished', async () => {
    const call = jest.fn().mockResolvedValue({ completion: 'in_progress' });
    await expect(ensureUploadFinished(api(call), 'a', () => true, 0, 0)).resolves.toBe(false);
  });

  it('leaves the error to the chat request when the server cannot say', async () => {
    const call = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(ensureUploadFinished(api(call), 'a', () => true)).resolves.toBe(true);
  });
});
