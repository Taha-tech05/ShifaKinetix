// All 13 region maps (region -> sub-region -> structure). The shoulder map is shared/regions_shoulder.json (built by scripts/build-region-map.mjs);
// the other 12 are src/regions/data/regions_<region>.json (built by scripts/build-region-maps.mjs). Static imports, so Metro bundles them.
// Draft, awaiting clinician review.
import shoulder from '../../../shared/regions_shoulder.json';
import abdomen from './data/regions_abdomen.json';
import ankle from './data/regions_ankle.json';
import calf from './data/regions_calf.json';
import chest from './data/regions_chest.json';
import elbow from './data/regions_elbow.json';
import forearm from './data/regions_forearm.json';
import head from './data/regions_head.json';
import hip from './data/regions_hip.json';
import knee from './data/regions_knee.json';
import lumbar from './data/regions_lumbar.json';
import neck from './data/regions_neck.json';
import wrist from './data/regions_wrist.json';
import type { RegionKey } from './registry';
import type { RegionMapData } from './regionMap';

const MAPS = { shoulder, knee, lumbar, ankle, neck, hip, elbow, wrist, chest, abdomen, calf, forearm, head } as unknown as Record<RegionKey, RegionMapData>;

/** The map of a region (every registry key has one). */
export const mapOf = (key: RegionKey): RegionMapData => MAPS[key];
