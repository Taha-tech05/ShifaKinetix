import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { FOLLOW_UP_HOURS, scheduleFollowUp } from '../care/followUpApi';
import type { FollowUpHours } from '../care/followUpApi';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { spacing } from '../theme';

/** A doctor asks the patient to check in again after 24, 48 or 72 hours. Only a case the patient sent. */
export function FollowUpChips({ api, intakeId }: { api: ApiClient; intakeId: string }) {
  const t = useT();
  const [busy, setBusy] = useState<FollowUpHours | null>(null);
  const [done, setDone] = useState<FollowUpHours | null>(null);
  const [failed, setFailed] = useState(false);
  const set = async (hours: FollowUpHours) => {
    if (busy) return;
    setBusy(hours); setFailed(false); setDone(null);
    try { await scheduleFollowUp(api, intakeId, hours); setDone(hours); }
    catch { setFailed(true); }
    finally { setBusy(null); }
  };
  return (
    <View style={styles.stack}>
      <AppText variant="secondary">{t('followUp.schedulePrompt')}</AppText>
      <View style={styles.row}>
        {FOLLOW_UP_HOURS.map((h) => (
          <Button key={h} variant="outline" label={t('followUp.schedule', { h })} disabled={busy !== null}
            onPress={() => { void set(h); }} />
        ))}
      </View>
      {done ? <AppText variant="secondary" accessibilityRole="alert">{t('followUp.scheduled', { h: done })}</AppText> : null}
      {failed ? <AppText variant="secondary" accessibilityRole="alert">{t('followUp.scheduleFailed')}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.sm }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } });
