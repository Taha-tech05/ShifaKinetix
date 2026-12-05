import type { LateHit, TypedDescription } from '../description/contract';
import { GateOutput } from '../gate/evaluate';
import { validDoctorReport } from './validation';
import type { PainTrace } from '../trace/state';

/** One ranked condition. The first three fields are the original contract; the rest are the server's optional extras. */
export interface DifferentialItem {
  condition: string;
  reason: string;
  source: string;
  conditionId?: string;
  rank?: number;
  /** A danger condition (kept first by the server's ranking). */
  flagged?: boolean;
  /** Doctor-only. Shown only when the server sends it. */
  score?: number;
  matchedFacts?: string[];
  contradictedFacts?: string[];
  unknownFacts?: string[];
  rankRationale?: string;
  label?: string;
}
export interface NarrowingOutput { candidates: { muscleId: string; confidence: number; reason: string }[]; cluster: boolean }
export interface EvidenceBlock {
  label: string;
  /** The credit lines. They travel with the quoted text and are always shown with it. */
  attribution: string[];
  items: { conditionId: string; passages: { chunkId: string; title: string; source: string; quote: string }[] }[];
}
/** `ranked`: a condition table ranked it. `blocked_by_gate`: the gate stopped it. `no_condition_table`: the region has no table yet. */
export type DownstreamState = 'ranked' | 'blocked_by_gate' | 'no_condition_table';

/** The patient's saved body selection, read-only, as the server sends it to a doctor. Null parts were not recorded: never guessed. */
export interface SavedSelection {
  regionId: string;
  subRegionId: string;
  point: { x: number; y: number; z: number } | null;
  hitStructure: { name: string; meshName: string; kind: 'muscle' | 'bone' | null } | null;
  layer: 'muscle' | 'bone' | null;
}

export interface DoctorReport {
  audience: 'doctor';
  label: 'draft, awaiting clinician review';
  intakeId: string;
  /** Registry key of the intake's region (any of the 13). Absent on older servers. */
  region?: string;
  facts: { label: string; value: string }[];
  gate: GateOutput;
  differential: DifferentialItem[];
  banner?: string;
  downstream?: DownstreamState | null;
  narrowing?: NarrowingOutput | null;
  /** Doctor-only. Absent on an older server; null when the patient's selection was not recorded. */
  selection?: SavedSelection | null;
  /** Patient-confirmed trace. Doctor-only and never used to change the gate or care level. */
  painTrace?: PainTrace | null;
  muscleNote?: string | null;
  movementsNotUsed?: string[];
  writeUpBy?: string;
  evidence?: EvidenceBlock | null;
  /** Present after patient consent and upload; the server restricts it to doctors authorized for this assessment. */
  description?: TypedDescription | null;
  lateHits?: LateHit[];
  /** The patient's AI chat on this assessment (doctor only), oldest first. The doctor conversation itself is in the thread. */
  aiChat?: { role: 'patient' | 'assistant'; kind: string; text: string; at: string }[];
}
export interface DoctorReportAccess {
  // Integrator supplies identity from authenticated server session, never a role picker.
  role: 'doctor' | 'patient' | 'physiotherapist' | 'anonymous';
  load: () => Promise<DoctorReport>;
}

export async function authorizedReport(access: DoctorReportAccess): Promise<DoctorReport> {
  if (access.role !== 'doctor') throw new Error('Doctor access required.');
  const report = await access.load();
  if (!validDoctorReport(report)) {
    throw new Error('Unexpected report audience or review status.');
  }
  return report;
}
