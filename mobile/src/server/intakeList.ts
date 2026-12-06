// GET /intakes (docs/server-api.md): all assessments for a doctor, only their own for a patient. Checked strictly.
import type { Verdict } from '../gate/evaluate';
import { CareError, careError } from '../care/careError';
import { int, isObj, onlyKeys, str } from '../care/strict';
import type { ThreadStatus } from '../care/chatApi';
import type { ApiClient } from '../storage/apiClient';

export interface IntakeSummary {
  intakeId: string;
  /** Registry key of the assessment's region. */
  region: string;
  createdAt: string;
  /** The last gate run the server recorded, or null if there is none. Null is never safe. */
  lastGateVerdict: Verdict | null;
  threadStatus: ThreadStatus | null;
  /** Patient list only: the My Care card status (server care_status.py). Absent from an older server. */
  careStatus?: CareStatus;
  /** Patient list only, when the server sends it: the doctor looking after the case. An older server leaves it out. */
  doctorName?: string | null;
  /** Sent to a doctor only. */
  patientId?: string;
  patientName?: string | null;
}
export const CARE_STATUSES = ['waiting_doctor', 'doctor_replied', 'follow_up_due', 'closed', 'not_sent'] as const;
export type CareStatus = (typeof CARE_STATUSES)[number];

export interface IntakeList { intakes: IntakeSummary[]; total: number }

/** The most the server gives in one page, and the most pages read: 1000 assessments, far above a demo. */
export const PAGE_SIZE = 200;
export const MAX_PAGES = 5;

function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not shown.', 'shape'); }

export function parseIntakeList(v: unknown, audience: 'doctor' | 'patient'): IntakeList {
  if (!isObj(v) || !onlyKeys(v, ['intakes', 'total']) || !Array.isArray(v.intakes) || !int(v.total) || v.total < 0) invalid();
  // a patient's list must not name anyone: those fields make a patient reply invalid
  const extra = audience === 'doctor' ? ['patientId', 'patientName'] : ['careStatus', 'doctorName'];
  for (const i of v.intakes) {
    if (!isObj(i) || !onlyKeys(i, ['intakeId', 'region', 'createdAt', 'lastGateVerdict', 'threadStatus'], extra)
      || !str(i.intakeId) || !i.intakeId || !str(i.region) || !str(i.createdAt)
      || !(i.lastGateVerdict === null || ['RED_FLAG', 'SAFE', 'CLARIFY'].includes(i.lastGateVerdict as string))
      || !(i.threadStatus === null || ['open', 'escalated', 'doctor_replied'].includes(i.threadStatus as string))
      || ('doctorName' in i && !(i.doctorName === null || str(i.doctorName)))
      || ('careStatus' in i && !CARE_STATUSES.includes(i.careStatus as CareStatus))
      || ('patientId' in i && !str(i.patientId)) || ('patientName' in i && !(i.patientName === null || str(i.patientName)))) invalid();
  }
  return v as unknown as IntakeList;
}

/**
 * Every assessment this account may see, newest first. All pages are read, so that sorting by urgency cannot leave an older urgent one
 * out. `total` is the server's count: if it is larger than the list, the screen must say so.
 */
export async function listIntakes(api: ApiClient, audience: 'doctor' | 'patient'): Promise<IntakeList> {
  const seen = new Map<string, IntakeSummary>();
  let total = 0;
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const reply = parseIntakeList(await api.call('GET', `/intakes?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`), audience);
      total = reply.total;
      // a new assessment can shift the pages while they are read: keep one entry for each
      for (const i of reply.intakes) if (!seen.has(i.intakeId)) seen.set(i.intakeId, i);
      if (reply.intakes.length < PAGE_SIZE || (page + 1) * PAGE_SIZE >= total) break;
    }
  } catch (e) { throw careError(e); }
  return { intakes: [...seen.values()], total };
}
