// Deterministic stand-in for expo-crypto in component tests. Screens that assert on ids replace it with their own jest.mock.
let n = 0;
export const randomUUID = () => `test-uuid-${++n}`;
export const digestStringAsync = async () => 'hashed';
export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' };
