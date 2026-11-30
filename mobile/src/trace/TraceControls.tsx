// The controls of the pain trace: draw or turn, the list for anyone who cannot draw, and the review the patient must confirm.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import type { TKey } from '../i18n';
import { mapOf } from '../regions/maps';
import { enabledRegionKeys, regionKeyOf } from '../regions/registry';
import { regionLabel } from '../regions/labels';
import type { SubRegionId } from '../regions/types';
import { useSettings, useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { useTheme } from '../ui/ThemeProvider';
import type { Candidate } from './snap';
import { canConfirm, canReview, currentStops, stopKey } from './state';
import type { Stop } from './state';
import { useTrace } from './store';
import { TraceGuidance } from './TraceGuidance';

/** Angles that turn the body. It faces the viewer at 0, and the patient's right side is on the left of the screen. */
const VIEWS: { key: TKey; yaw: number }[] = [
  { key: 'trace.front', yaw: 0 }, { key: 'trace.back', yaw: Math.PI },
  { key: 'trace.rightSide', yaw: Math.PI / 2 }, { key: 'trace.leftSide', yaw: -Math.PI / 2 },
];

function useAreaName() {
  useSettings((s) => s.language); // redraw when the language changes
  const t = useT();
  return (a: { regionId: string | null; subRegionId: string | null }) =>
    (a.regionId && a.subRegionId ? regionLabel(a.regionId, a.subRegionId as SubRegionId) : null) ?? t('trace.unresolved');
}

/** The list: region and side, then the part of it. It stores areas only, never points. */
function AreaList({ onPick }: { onPick: (a: Candidate) => void }) {
  const t = useT();
  const language = useSettings((s) => s.language) ?? 'en';
  const [regionId, setRegionId] = useState<string | null>(null);
  const regions = enabledRegionKeys().flatMap((key) => mapOf(key).regions.map((r) => ({ id: r.id, name: r.labels[language] })));
  if (!regionId) {
    return (
      <View style={styles.wrap}>
        <AppText variant="bodyStrong" accessibilityRole="header">{t('trace.pickArea')}</AppText>
        {regions.map((r) => <Chip key={r.id} large label={r.name} onPress={() => setRegionId(r.id)} />)}
      </View>
    );
  }
  const map = mapOf(regionKeyOf(regionId)!);
  const parts = map.subRegions.filter((s) => (map.regions.find((r) => r.id === regionId)!.subRegions[s.id] ?? []).length > 0);
  return (
    <View style={styles.wrap}>
      <AppText variant="bodyStrong" accessibilityRole="header">{regions.find((r) => r.id === regionId)!.name}</AppText>
      {parts.map((s) => (
        <Chip key={s.id} large label={s.labels[language]} onPress={() => {
          onPick({ regionId, subRegionId: s.id });
          AccessibilityInfo.announceForAccessibility?.(`${t('trace.added')} ${regionLabel(regionId, s.id) ?? ''}`);
          setRegionId(null);
        }} />
      ))}
      <Chip large emphasis="quiet" label={t('common.back')} onPress={() => setRegionId(null)} />
    </View>
  );
}

function Numbered({ stops }: { stops: Stop[] }) {
  const t = useT();
  const { colors } = useTheme();
  const name = useAreaName();
  return (
    <View style={styles.list}>
      {stops.map((s, i) => {
        // the two ends are named in words, never by colour alone
        const end = i === 0 ? t('trace.start') : i === stops.length - 1 ? t('trace.end') : null;
        return <AppText key={stopKey(s)} variant="body" color={colors.text}>{`${i + 1}. ${name(s)}${end ? ` (${end})` : ''}`}</AppText>;
      })}
    </View>
  );
}

export function TraceControls({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const name = useAreaName();
  const { trace, drawing, dispatch, setDrawing, turnTo, bodyFailed } = useTrace();
  const [list, setList] = useState(false);

  // with a screen reader on, drawing is not usable: start with the list
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled?.().then((on) => { if (live && on) setList(true); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  // without the 3D body there is nothing to draw on: a half-drawn path cannot go on, so it is cleared for the list
  useEffect(() => {
    if (bodyFailed && trace.inputMethod === 'drag' && trace.phase === 'drawing') dispatch({ type: 'clear' });
  }, [bodyFailed, trace.inputMethod, trace.phase, dispatch]);

  const stops = currentStops(trace);

  if (trace.phase === 'confirmed' || trace.phase === 'unknown') {
    return (
      <View style={styles.wrap}>
        <AppText variant="body" accessibilityRole="alert">{t(trace.phase === 'unknown' ? 'trace.savedUnknown' : 'trace.saved')}</AppText>
        {trace.phase === 'confirmed' ? <Numbered stops={stops} /> : null}
        <TraceGuidance />
        <Button label={t('common.continue')} onPress={onDone} />
        <Button variant="text" label={t('trace.startAgain')} onPress={() => dispatch({ type: trace.phase === 'unknown' ? 'clear' : 'adjust' })} />
      </View>
    );
  }

  if (trace.phase === 'review') {
    return (
      <View style={styles.wrap}>
        <AppText variant="h3" accessibilityRole="header">{t('trace.reviewTitle')}</AppText>
        <Numbered stops={stops} />
        {stops.filter((s) => s.resolution === 'ambiguous').map((s) => (
          <View key={stopKey(s)} style={styles.wrap}>
            <AppText variant="bodyStrong">{t('trace.which', { n: stops.indexOf(s) + 1 })}</AppText>
            {(s.candidates ?? []).map((c) => (
              <Chip key={`${c.regionId}/${c.subRegionId}`} large label={name(c)}
                selected={s.chosenByPatient === true && s.regionId === c.regionId && s.subRegionId === c.subRegionId}
                onPress={() => dispatch({ type: 'choose', key: stopKey(s), area: c })} />
            ))}
            <Chip large emphasis="quiet" label={t('answer.notSure')} selected={s.chosenByPatient === false}
              onPress={() => dispatch({ type: 'choose', key: stopKey(s), area: null })} />
          </View>
        ))}
        <Button label={t('trace.confirm')} disabled={!canConfirm(trace)} onPress={() => dispatch({ type: 'confirm' })} />
        <Button variant="outline" label={t('trace.adjust')} onPress={() => dispatch({ type: 'adjust' })} />
      </View>
    );
  }

  const useList = list || bodyFailed || trace.inputMethod === 'list';
  return (
    <View style={styles.wrap}>
      <AppText variant="h3" accessibilityRole="header">{t('trace.title')}</AppText>
      <AppText variant="body">{t(useList ? 'trace.listHelp' : 'trace.drawHelp')}</AppText>
      {useList ? <AreaList onPick={(area) => dispatch({ type: 'pick', area })} /> : (
        <>
          <View style={styles.row}>
            <Chip label={t('trace.draw')} selected={drawing} onPress={() => setDrawing(true)} />
            <Chip label={t('trace.turn')} selected={!drawing} onPress={() => setDrawing(false)} />
          </View>
          <View style={styles.row}>{VIEWS.map((v) => <Chip key={v.key} label={t(v.key)} onPress={() => turnTo(v.yaw)} />)}</View>
        </>
      )}
      {stops.length > 0 ? <Numbered stops={stops} /> : null}
      {trace.points.length > 0 && stops.length === 0 ? <AppText variant="secondary" color={colors.muted}>{t('trace.noArea')}</AppText> : null}
      {trace.full ? <AppText variant="secondary" color={colors.caution} accessibilityRole="alert">{t('trace.full')}</AppText> : null}
      {trace.phase === 'drawing' ? (
        <View style={styles.row}>
          <Chip label={t('trace.undo')} onPress={() => dispatch({ type: 'undo' })} />
          <Chip label={t('trace.clear')} onPress={() => dispatch({ type: 'clear' })} />
        </View>
      ) : null}
      <Button label={t('trace.review')} disabled={!canReview(trace)} onPress={() => dispatch({ type: 'review' })} />
      {trace.inputMethod === null && !bodyFailed ? <Button variant="outline" label={t(useList ? 'trace.drawInstead' : 'trace.listInstead')} onPress={() => setList(!useList)} /> : null}
      <Button variant="outline" label={t('trace.cannot')} onPress={() => dispatch({ type: 'cannot' })} />
      <Button variant="text" label={t('trace.skip')} onPress={onSkip} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { gap: 4 },
});
