// A phone engine without Unicode pattern properties: the checker turns itself off (typing with it) and nothing else breaks.
const Real = RegExp;
beforeAll(() => {
  global.RegExp = function Fake(pattern: string, flags?: string) {
    if (typeof pattern === 'string' && pattern.includes('\\p{')) throw new SyntaxError('Invalid regular expression');
    return new Real(pattern, flags);
  } as unknown as RegExpConstructor;
});
afterAll(() => { global.RegExp = Real; });

test('loading does not throw; nothing counts as checked and no region offers typing', () => {
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { canCheckTyped, detect } = require('../src/description/localDetector') as typeof import('../src/description/localDetector');
    expect(canCheckTyped('shoulder')).toBe(false);
    expect(detect('i cannot breathe', 'shoulder')).toBeNull(); // "not checked", never "no hit"
  });
});
