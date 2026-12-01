// The patient's typed description in the doctor report (doctor only). Order from docs/trace-and-description-plan.md section 12.
// No server sends it yet (docs/pending.md SD-8). Nothing here ever reassures: an empty hit list shows no line at all.
import { StyleSheet, Text, View } from 'react-native';
import { useSafetyStyles } from '../components/SafetyUI';
import { FIELD_KEYS } from '../description/contract';
import type { Check, LateHit, TypedDescription } from '../description/contract';
import { useT } from '../store/settings';

const unique = (items: string[]) => [...new Set(items)].join(', ');
const LATE = {
  awaiting_tap: 'doctorReport.lateAwaiting', tapped_after_detection: 'doctorReport.lateTapped', unmapped: 'doctorReport.lateUnmapped',
} as const;
const CHECK = { run: 'doctorReport.checkRan', unavailable: 'doctorReport.checkUnavailable', not_needed: 'doctorReport.checkNotNeeded' } as const;

export function DoctorDescription({ description: d, lateHits }: { description?: TypedDescription | null; lateHits?: LateHit[] }) {
  const styles = useSafetyStyles();
  const t = useT();
  const late = lateHits ?? [];
  if (!d && late.length === 0) return null;
  const checks: [string, Check][] = d ? [
    [t('doctorReport.checkPhone'), d.localCheck],
    [t('doctorReport.checkServer'), d.serverOriginalCheck],
    [t('doctorReport.checkTranslation'), d.serverTranslationCheck],
  ] : [];
  const ran = checks.flatMap(([, c]) => (c.status === 'run' ? [c] : []));
  const hits = unique([...(d?.hitQuestionIds ?? []), ...ran.flatMap((c) => c.hitQuestionIds)]);
  const unmapped = unique([...(d?.unmappedTopicIds ?? []), ...ran.flatMap((c) => c.unmappedTopicIds)]);
  const confirmed = d ? FIELD_KEYS.filter((k) => d.fields[k].state === 'confirmed') : [];
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.wordsTitle')}</Text>
    {d ? <>
      {/* exactly as stored; Urdu reads right to left */}
      <Text style={[styles.body, d.language === 'ur' || /[؀-ۿ]/.test(d.rawText) ? own.rtl : own.ltr]}>{d.rawText}</Text>
      {d.translation === null ? <Text style={styles.caption}>{t('doctorReport.noTranslation')}</Text> : <>
        <Text style={styles.caption}>{t('doctorReport.translationLabel')}</Text>
        <Text style={styles.body}>{d.translation}</Text>
      </>}
      <Text style={styles.caption}>{t(d.coverage === 'universal_only' ? 'doctorReport.coverageUniversal' : 'doctorReport.coverageRegion')}</Text>
      {checks.map(([name, check]) => <Text key={name} style={styles.caption}>{t(CHECK[check.status], { name })}</Text>)}
      {hits ? <Text style={styles.body}>{t('doctorReport.wordHits', { list: hits })}</Text> : null}
      {unmapped ? <Text style={styles.body}>{t('doctorReport.wordUnmapped', { list: unmapped })}</Text> : null}
    </> : null}
    {late.length > 0 ? <>
      <Text style={styles.caption}>{t('doctorReport.lateTitle')}</Text>
      {late.map((h, i) => <Text key={i} style={styles.body}>{t(LATE[h.questionStatus], { topic: h.topicId })}</Text>)}
    </> : null}
    {d && confirmed.length > 0 ? <>
      <Text style={styles.caption}>{t('doctorReport.fieldsTitle')}</Text>
      <Text style={styles.caption}>{t('doctorReport.aiLabel')}</Text>
      {confirmed.map((k) => <Text key={k} style={styles.body}>{`${k}: ${d.fields[k].values.join(', ')}`}</Text>)}
    </> : null}
  </View>;
}

const own = StyleSheet.create({
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
});
