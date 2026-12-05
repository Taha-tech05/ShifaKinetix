import type { Ionicons } from '@expo/vector-icons';
import type { Level, Verdict } from '../gate/evaluate';
import type { TKey } from '../i18n';
import type { Palette } from '../ui/theme';

/** The doctor's badge for a case. It only names what the gate returned (verdict and level); it is never worked out from anything else. */
export type CareKey = 'EMERGENCY' | 'URGENT' | 'SOON' | 'ROUTINE' | 'CLARIFY' | 'NONE';

/**
 * RED_FLAG is EMERGENCY or URGENT (a red flag without a level is shown as URGENT, as the server's gate itself does), SAFE is SOON or
 * ROUTINE, CLARIFY has no level yet. A missing verdict, or a SAFE with no level, is NONE ("Not recorded"): never a safe-looking value.
 */
export function careKey(verdict: Verdict | null | undefined, level: Level | null | undefined): CareKey {
  if (!verdict) return 'NONE';
  if (verdict === 'CLARIFY') return 'CLARIFY';
  if (verdict === 'RED_FLAG') return level === 'EMERGENCY' ? 'EMERGENCY' : 'URGENT';
  return level === 'SOON' ? 'SOON' : level === 'ROUTINE' ? 'ROUTINE' : 'NONE';
}

export const CARE_LABEL: Record<CareKey, TKey> = {
  EMERGENCY: 'doctorUi.care.emergency', URGENT: 'doctorUi.care.urgent', SOON: 'doctorUi.care.soon',
  ROUTINE: 'doctorUi.care.routine', CLARIFY: 'doctorUi.care.clarify', NONE: 'doctorUi.care.none',
};
export const CARE_ICON: Record<CareKey, keyof typeof Ionicons.glyphMap> = {
  EMERGENCY: 'alert-circle', URGENT: 'warning', SOON: 'time-outline', ROUTINE: 'checkmark-circle-outline',
  CLARIFY: 'help-circle-outline', NONE: 'remove-circle-outline',
};

/**
 * Colours come from the theme only. Red (danger) is for urgency: Emergency solid, Urgent tinted (Taha's decision, 2026-12-05).
 * Soon uses the warning colour; Routine the safe colour. Errors are never red.
 */
export function careColors(key: CareKey, c: Palette): { bg: string; fg: string; border: string } {
  switch (key) {
    case 'EMERGENCY': return { bg: c.danger, fg: c.onAccent, border: c.danger };
    case 'URGENT': return { bg: c.dangerTint, fg: c.dangerDark, border: c.dangerBorder };
    case 'SOON': return { bg: c.cautionTint, fg: c.caution, border: c.cautionBorder };
    case 'ROUTINE': return { bg: c.safeTint, fg: c.safe, border: c.safeBorder };
    case 'CLARIFY': return { bg: c.cautionTint, fg: c.caution, border: c.cautionBase };
    default: return { bg: c.surface, fg: c.muted, border: c.lineStrong };
  }
}

/** Order for lists: the most worrying first. */
export const CARE_ORDER: Record<CareKey, number> = { EMERGENCY: 0, URGENT: 1, CLARIFY: 2, NONE: 3, SOON: 4, ROUTINE: 5 };
