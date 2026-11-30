import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { REGIONS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { listIntakes } from '../server/intakeList';
import type { IntakeSummary } from '../server/intakeList';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { careError, CareError } from './careError';
import { careErrorKey } from './careText';
import { MyCareThread } from './MyCareThread';

/** The most assessments offered to choose from. */
const MAX_CHOICES = 10;

interface Props {
  /** The patient's server connection, or null when not signed in as a patient. */
  api: ApiClient | null;
  /** The latest assessment sent from this phone in this run, or null. */
  recentId: string | null;
  /** True for the shared demo account: its list holds other phones' assessments, so it is never asked for. */
  shared: boolean;
  focused: boolean;
}

/**
 * My Care: the patient's own conversations, found again after the app restarts. It opens the assessment just sent; otherwise the newest
 * one with a conversation. Nothing here shows a verdict or anything about what may be wrong.
 */
export function MyCareAssessments({ api, recentId, shared, focused }: Props) {
  const t = useT();
  const [list, setList] = useState<IntakeSummary[] | null>(null);
  const [error, setError] = useState<CareError | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  // a newly sent assessment opens, whatever was picked before (this tab stays mounted)
  const [seenRecent, setSeenRecent] = useState(recentId);
  if (seenRecent !== recentId) {
    setSeenRecent(recentId);
    setChosen(null);
  }
  const listed = !!api && !shared;
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!listed || !api || !focused) return;
    let live = true;
    listIntakes(api, 'patient')
      .then((v) => { if (live) { setList(v.intakes); setError(null); } })
      .catch((e: unknown) => { if (live) setError(careError(e)); });
    return () => { live = false; };
  }, [listed, api, focused, recentId, attempt]);
  const retry = () => { setError(null); setAttempt((n) => n + 1); };
  const retryButton = <Button variant="outline" label={t('care.listRetry')} onPress={retry} />;

  const all = listed ? (list ?? []) : [];
  const selected = chosen ?? recentId ?? all.find((i) => i.threadStatus !== null)?.intakeId ?? all[0]?.intakeId ?? null;
  // the newest one is always offered, conversation or not: it must stay possible to open it and check in on it
  const choices = all.filter((i, n) => n === 0 || i.threadStatus !== null || i.intakeId === selected || i.intakeId === recentId)
    .slice(0, MAX_CHOICES);

  // "there is no assessment" is only said once the server has said so
  if (listed && !selected && error) {
    return <View style={styles.stack}><Card tone="gray"><AppText variant="body" accessibilityRole="alert">{t(careErrorKey(error))}</AppText></Card>{retryButton}</View>;
  }
  if (listed && !selected && list === null) return <Card tone="gray"><AppText variant="body">{t('care.listLoading')}</AppText></Card>;

  const regionOfSelected = all.find((i) => i.intakeId === selected)?.region;
  const areaName = (region: string) => (region in REGIONS ? t(`care.area.${region as RegionKey}`) : region);
  const sameDay = (a: IntakeSummary, b: IntakeSummary) => a.region === b.region && a.createdAt.slice(0, 10) === b.createdAt.slice(0, 10);
  /** The day; the time too when another choice has the same area and day; and the end of the id if even the minute is shared. */
  const when = (i: IntakeSummary) => {
    const twins = choices.filter((o) => o !== i && sameDay(o, i));
    if (twins.length === 0) return [i.createdAt.slice(0, 10)];
    const time = `${i.createdAt.slice(11, 16)} UTC`;
    const sameMinute = twins.some((o) => o.createdAt.slice(11, 16) === i.createdAt.slice(11, 16));
    return [i.createdAt.slice(0, 10), time, ...(sameMinute ? [`…${i.intakeId.slice(-4)}`] : [])];
  };
  return (
    <View style={styles.stack}>
      {listed && error ? <AppText variant="secondary" accessibilityRole="alert">{t('care.listFailed')}</AppText> : null}
      {listed && error ? retryButton : null}
      {choices.length > 1 ? (
        <View style={styles.stack}>
          <AppText variant="secondary">{t('care.listChoose')}</AppText>
          {choices.map((i) => {
            const words = [areaName(i.region), ...when(i), i.threadStatus === 'doctor_replied' ? t('care.listReplied') : null]
              .filter(Boolean).join(' · ');
            return (
              <Button key={i.intakeId} label={words} variant={i.intakeId === selected ? undefined : 'outline'}
                onPress={() => setChosen(i.intakeId)} />
            );
          })}
        </View>
      ) : null}
      {api && selected ? (
        <Button variant="outline" label={t('checkIn.open')} onPress={() => router.push({ pathname: '/check-in',
          params: { intake: selected, ...(regionOfSelected ? { region: regionOfSelected } : {}) } } as never)} />
      ) : null}
      {/* keyed: another assessment starts with an empty conversation, never with the last one's messages */}
      <MyCareThread key={selected ?? 'none'} api={api} intakeId={selected} focused={focused} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
