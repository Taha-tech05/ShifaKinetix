// Fixed words shown to the patient when a trace reaches further than the safety questions did, or over too many muscles. Region
// level only: no muscle, condition or advice about care level. Draft wording, awaiting Zaid and a clinician (docs/pending.md ZD-2T).
import { View } from 'react-native';
import { regionLabel } from '../regions/labels';
import { useSession } from '../store/session';
import { useT } from '../store/settings';
import { BotBubble } from '../ui/chat';
import { currentTraceEvidence } from './evidence';
import { useTrace } from './store';

export function TraceGuidance() {
  const t = useT();
  const selection = useSession((s) => s.selection);
  useTrace((s) => s.trace); // redraw when the trace changes
  const flags = currentTraceEvidence()?.flags ?? [];
  const area = selection ? regionLabel(selection.regionId, selection.subRegionId) : null;
  const reachesFurther = flags.includes('crosses_regions') || flags.includes('touches_chest_jaw_abdomen');
  if (!reachesFurther && !flags.includes('too_many_candidates')) return null;
  return (
    <View style={{ gap: 10 }}>
      {reachesFurther ? <BotBubble tone="caution">{t('trace.guidanceOther', { area: area ?? '' })}</BotBubble> : null}
      {flags.includes('too_many_candidates') ? <BotBubble>{t('trace.guidanceMany')}</BotBubble> : null}
    </View>
  );
}
