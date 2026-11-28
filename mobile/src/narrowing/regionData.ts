// The narrowing data of every region: the question banks (shared/narrowing_bank_<region>.json, shared/structure_type_bank_<region>.json)
// and the muscles and movements (shared/narrowing_<region>.json; the shoulder's candidates come from its region map). Static imports,
// so Metro bundles them. Draft, awaiting clinician review.
import { LEGACY_FLOW_REGION, regionKeyOf } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import shoulderBank from '../../../shared/narrowing_bank_shoulder.json';
import shoulderStructure from '../../../shared/structure_type_bank_shoulder.json';
import kneeBank from '../../../shared/narrowing_bank_knee.json';
import kneeStructure from '../../../shared/structure_type_bank_knee.json';
import lumbarBank from '../../../shared/narrowing_bank_lumbar.json';
import lumbarStructure from '../../../shared/structure_type_bank_lumbar.json';
import ankleBank from '../../../shared/narrowing_bank_ankle.json';
import ankleStructure from '../../../shared/structure_type_bank_ankle.json';
import neckBank from '../../../shared/narrowing_bank_neck.json';
import neckStructure from '../../../shared/structure_type_bank_neck.json';
import hipBank from '../../../shared/narrowing_bank_hip.json';
import hipStructure from '../../../shared/structure_type_bank_hip.json';
import elbowBank from '../../../shared/narrowing_bank_elbow.json';
import elbowStructure from '../../../shared/structure_type_bank_elbow.json';
import wristBank from '../../../shared/narrowing_bank_wrist.json';
import wristStructure from '../../../shared/structure_type_bank_wrist.json';
import chestBank from '../../../shared/narrowing_bank_chest.json';
import chestStructure from '../../../shared/structure_type_bank_chest.json';
import abdomenBank from '../../../shared/narrowing_bank_abdomen.json';
import abdomenStructure from '../../../shared/structure_type_bank_abdomen.json';
import calfBank from '../../../shared/narrowing_bank_calf.json';
import calfStructure from '../../../shared/structure_type_bank_calf.json';
import forearmBank from '../../../shared/narrowing_bank_forearm.json';
import forearmStructure from '../../../shared/structure_type_bank_forearm.json';
import headBank from '../../../shared/narrowing_bank_head.json';
import headStructure from '../../../shared/structure_type_bank_head.json';
import kneeData from '../../../shared/narrowing_knee.json';
import lumbarData from '../../../shared/narrowing_lumbar.json';
import ankleData from '../../../shared/narrowing_ankle.json';
import neckData from '../../../shared/narrowing_neck.json';
import hipData from '../../../shared/narrowing_hip.json';
import elbowData from '../../../shared/narrowing_elbow.json';
import wristData from '../../../shared/narrowing_wrist.json';
import chestData from '../../../shared/narrowing_chest.json';
import abdomenData from '../../../shared/narrowing_abdomen.json';
import calfData from '../../../shared/narrowing_calf.json';
import forearmData from '../../../shared/narrowing_forearm.json';
import headData from '../../../shared/narrowing_head.json';

export const DISCRIMINATOR_BANKS = {
  shoulder: shoulderBank,
  knee: kneeBank,
  lumbar: lumbarBank,
  ankle: ankleBank,
  neck: neckBank,
  hip: hipBank,
  elbow: elbowBank,
  wrist: wristBank,
  chest: chestBank,
  abdomen: abdomenBank,
  calf: calfBank,
  forearm: forearmBank,
  head: headBank,
} as unknown as Record<RegionKey, { label: string; questions: unknown[] }>;

export const STRUCTURE_BANKS = {
  shoulder: shoulderStructure,
  knee: kneeStructure,
  lumbar: lumbarStructure,
  ankle: ankleStructure,
  neck: neckStructure,
  hip: hipStructure,
  elbow: elbowStructure,
  wrist: wristStructure,
  chest: chestStructure,
  abdomen: abdomenStructure,
  calf: calfStructure,
  forearm: forearmStructure,
  head: headStructure,
} as unknown as Record<RegionKey, { label: string; categories: unknown; questions: unknown[] }>;

export interface RegionMuscle {
  id: string;
  name: string;
  /** The map structures that make up this muscle, per side (a muscle with two heads has two). */
  structureIds: { right: string[]; left: string[] };
  /** What each movement is expected to show for this muscle (the same table the server scores with). */
  profile?: Record<string, { expect: boolean; w: number }>;
}
export interface RegionNarrowing {
  muscles: RegionMuscle[];
  movements: { id: string; positiveWhen?: ('painful' | 'weak' | 'unableToDo')[] }[];
}

/** Every region but the shoulder, whose candidates are the structures of its region map. */
export const REGION_NARROWING = {
  knee: kneeData,
  lumbar: lumbarData,
  ankle: ankleData,
  neck: neckData,
  hip: hipData,
  elbow: elbowData,
  wrist: wristData,
  chest: chestData,
  abdomen: abdomenData,
  calf: calfData,
  forearm: forearmData,
  head: headData,
} as unknown as Partial<Record<RegionKey, RegionNarrowing>>;

/**
 * The region of a narrowing input. No region id at all is the legacy shoulder-only flow; an id that is not a region id is NO region,
 * and so gets no questions, no muscles and no movements (fail closed).
 */
export const narrowingRegion = (regionId: string | null | undefined): RegionKey | null =>
  regionId === null || regionId === undefined ? LEGACY_FLOW_REGION : regionKeyOf(regionId);
