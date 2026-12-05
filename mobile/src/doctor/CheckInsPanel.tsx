import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { listCheckIns } from '../care/followUpApi';
import type { CheckInRecord } from '../care/followUpApi';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { spacing } from '../theme';

/** The patient's past check-ins, fetched only when the doctor asks (each read is recorded by the server). */
export function CheckInsPanel({ api, intakeId }: { api: ApiClient; intakeId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CheckInRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true); setFailed(false);
    try { setItems(await listCheckIns(api, intakeId)); } catch { setFailed(true); }
  };
  return (
    <View style={styles.stack}>
      <Button variant="outline" label={t('followUp.showCheckIns')} onPress={() => { void load(); }} />
      {open && failed ? <AppText variant="secondary" accessibilityRole="alert">{t('followUp.checkInsFailed')}</AppText> : null}
      {open && items ? (items.length === 0
        ? <AppText variant="secondary">{t('followUp.noCheckIns')}</AppText>
        : items.map((c) => (
          <Card key={c.id} tone="gray">
            <AppText>{t(`checkIn.${c.status}` as const)} · {c.at.slice(0, 10)}</AppText>
            {c.gateVerdict !== 'SAFE' ? <AppText variant="secondary">{t('followUp.wasEscalated')}</AppText> : null}
          </Card>
        ))) : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.sm } });
