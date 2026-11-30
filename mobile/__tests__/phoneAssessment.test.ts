// The region sent with typed words comes from the assessment itself, and "unknown" is never turned into the shoulder.
import { savedIntakeRegion } from '../src/care/phoneAssessment';

const mockStore = { storedRegion: jest.fn() };
const mockOpen = jest.fn(async () => mockStore);
jest.mock('../src/storage/nativeStore', () => ({ openIntakeStore: () => mockOpen() }));

beforeEach(() => { mockStore.storedRegion.mockReset(); mockOpen.mockClear(); });

test('the region stored on the assessment is sent', async () => {
  mockStore.storedRegion.mockResolvedValue('knee');
  expect(await savedIntakeRegion('a')).toBe('knee');
  expect(mockStore.storedRegion).toHaveBeenCalledWith('a');
});

test.each([
  ['an old row, or an assessment not saved on this phone', null],
  ['a region with no safety bank', ''],
  ['a name that is not a region', 'hand'],
])('%s sends no region', async (_name, stored) => {
  mockStore.storedRegion.mockResolvedValue(stored);
  expect(await savedIntakeRegion('a')).toBeUndefined();
});

test('a phone database that cannot be read sends no region', async () => {
  mockOpen.mockRejectedValueOnce(new Error('disk'));
  expect(await savedIntakeRegion('a')).toBeUndefined();
});
