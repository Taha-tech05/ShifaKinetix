import type { PackMeta } from '../../screens/model3d/loadPack';
import type { BodySex } from '../../regions/types';

// Metro resolves these at bundle time. Only the lite packs are shipped (see docs/3d-model.md).
export const LITE_BIN: number = require('../../../assets/models/pack/body-lite.bin');
export const LITE_META: PackMeta = require('../../../assets/models/pack/body-lite.json');
// Schematic female variant (build v5): same layout, mesh names and materials, only vertex positions differ.
export const FEMALE_BIN: number = require('../../../assets/models/pack/body-lite-female.bin');
export const FEMALE_META: PackMeta = require('../../../assets/models/pack/body-lite-female.json');

export const packFor = (sex: BodySex): { bin: number; meta: PackMeta } => (sex === 'female' ? { bin: FEMALE_BIN, meta: FEMALE_META } : { bin: LITE_BIN, meta: LITE_META });
