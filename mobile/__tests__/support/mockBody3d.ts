// The doctor panel draws the 3D body; in these tests it is replaced by a stub (the three.js modules are not loadable in Jest).
jest.mock('../../src/components/body3d/Body3D', () => ({ Body3D: () => null }));
jest.mock('../../src/components/body3d/usePack', () => ({ usePack: () => ({ status: 'ready', pack: {} }) }));
jest.mock('../../src/components/body3d/useScreenFocused', () => ({ useScreenFocused: () => true }));
