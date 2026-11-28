// Where to point on the model for a structure type that has no mesh of its own (tendon, bursa, capsule, joint, nerve).
// The nearest bone or muscle region is highlighted and the screens call it an "approximate area".
import { regionIdFor, REGIONS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { mapOf } from '../regions/maps';
import { REGION_MAP, structuresIn } from '../regions/regionMap';
import type { BodyLayer, Side, SubRegionId } from '../regions/types';
import type { Category } from './structureBank';

const ofSide = (side: Side) => Object.entries(REGION_MAP.structures).filter(([, s]) => s.side === side);

/** Structure ids to highlight for a category (right-side or left-side structures, by `side`). Empty for nothing to show. */
export function approxAreaIds(category: Category, side: Side, sub: SubRegionId | null, region: RegionKey = 'shoulder'): string[] {
  if (region !== 'shoulder') return regionAreaIds(category, side, sub, region);
  const regionId = regionIdFor('shoulder', side); // the name rules below are the shoulder's
  switch (category) {
    case 'JOINT_CAPSULE':
      // the joint capsule and ligaments of the shoulder and the AC joint: they have meshes (kept as "muscle" kind in the map)
      return ofSide(side)
        .filter(([, s]) => /glenohumeral|acromioclavicular|capsule of glenohumeral|coraco acromial/i.test(s.name) || /glenohumeral|acromioclavicular/i.test(s.label))
        .map(([id]) => id);
    case 'BONE': {
      const inArea = sub ? structuresIn(regionId, sub, 'bone').map((x) => x.id) : [];
      const bones = ofSide(side).filter(([, s]) => s.kind === 'bone' && /humerus|clavicle|scapula/i.test(s.name)).map(([id]) => id);
      return inArea.length > 0 ? inArea.filter((id) => /humerus|clavicle|scapula/i.test(REGION_MAP.structures[id].name)) : bones;
    }
    case 'NERVE_NECK':
      // the muscles at the side of the neck, the closest region to the neck that the model shows
      return ofSide(side)
        .filter(([, s]) => /descending part of trapezius|levator scapulae/i.test(s.name))
        .map(([id]) => id);
    default:
      return [];
  }
}

/**
 * The other regions: the bones, or the ligaments, capsules and discs, of the tapped area (of the whole region when the area has none).
 * There is no honest place on the model for "nerve", so nothing is highlighted for it.
 */
function regionAreaIds(category: Category, side: Side, sub: SubRegionId | null, region: RegionKey): string[] {
  if (category !== 'BONE' && category !== 'JOINT_CAPSULE') return [];
  const map = mapOf(region);
  const regionId = REGIONS[region].sided ? regionIdFor(region, side) : region;
  const wanted = (s: { kind: string; name: string }) => (category === 'BONE' ? s.kind === 'bone' : /ligament|capsule|menisc|labrum|disc/i.test(s.name));
  const inArea = sub ? structuresIn(regionId, sub).filter((x) => wanted(x.structure)).map((x) => x.id) : [];
  if (inArea.length > 0) return inArea;
  return Object.entries(map.structures).filter(([, s]) => (s.side === null || s.side === side) && wanted(s)).map(([id]) => id);
}

/** Every structure that may be highlighted for a category, so the viewer can give each its own material. */
export function approxTrackedIds(side: Side): string[] {
  const ids = new Set<string>();
  (['JOINT_CAPSULE', 'BONE', 'NERVE_NECK'] as Category[]).forEach((c) => approxAreaIds(c, side, null).forEach((id) => ids.add(id)));
  return [...ids];
}

/** The layer to show for a set of structure ids: bone when they are all bones, else muscle. */
export function layerFor(ids: string[]): BodyLayer {
  return ids.length > 0 && ids.every((id) => REGION_MAP.structures[id]?.kind === 'bone') ? 'bone' : 'muscle';
}
