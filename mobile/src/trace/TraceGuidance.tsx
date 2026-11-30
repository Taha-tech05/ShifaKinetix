// Fixed words shown to the patient when part of a trace is, or may be, outside the area the safety questions were chosen for,
// or covers too many muscles. No muscle or condition is named, and no care level changes. English approved by Zaid
// (docs/review/trace-wording-zd2t.md); Urdu and Roman Urdu are not native-reviewed. Draft, awaiting clinician review.
import { View } from 'react-native';
import { useT } from '../store/settings';
import { BotBubble } from '../ui/chat';
import { currentTraceEvidence } from './evidence';
import { useTrace } from './store';

export function TraceGuidance() {
  const t = useT();
  useTrace((s) => s.trace); // redraw when the trace changes
  const evidence = currentTraceEvidence();
  const outside = evidence?.mayBeOutside ?? false;
  const many = evidence?.flags.includes('too_many_candidates') ?? false;
  if (!outside && !many) return null;
  return (
    <View style={{ gap: 10 }}>
      {outside ? <BotBubble tone="caution">{t('trace.guidanceOther')}</BotBubble> : null}
      {many ? <BotBubble>{t('trace.guidanceMany')}</BotBubble> : null}
    </View>
  );
}
