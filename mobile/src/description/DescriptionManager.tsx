/** Manage an already uploaded patient description. This screen is independent of current region and app-language readiness. */
import { useEffect, useState } from 'react';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useServer } from '../server/connection';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';

export function DescriptionManager({ intakeId }: { intakeId: string | null }) {
  const t = useT();
  const { colors } = useTheme();
  const api = useServer((s) => s.api);
  const identity = useServer((s) => s.identity);
  const role = identity?.role;
  const key = role === 'patient' && intakeId ? `${identity?.id ?? ''}:${intakeId}` : null;
  const [record, setRecord] = useState<{ key: string; text: string | null; stored: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ key: string; text: string } | null>(null);

  useEffect(() => {
    if (!key || !intakeId || !api) return undefined;
    let active = true;
    void api.patientDescription(intakeId).then((result) => {
      if (!active) return;
      setRecord({ key, stored: result.stored, text: result.stored ? result.text : null });
    }).catch(() => { if (active) setMessage({ key, text: t('describe.notSent') }); });
    return () => { active = false; };
  }, [key, intakeId, api, t]);

  const current = key && record?.key === key ? record : null;
  const stored = current?.stored ?? false;
  const text = current?.text ?? null;
  const currentMessage = key && message?.key === key ? message.text : '';

  async function remove() {
    if (!intakeId || !api || role !== 'patient' || !key) return;
    setBusy(true); setMessage(null);
    try {
      await api.deleteDescription(intakeId);
      setRecord({ key, stored: false, text: null }); setMessage({ key, text: t('describe.deleted') });
    } catch { setMessage({ key, text: t('describe.deleteFailed') }); }
    finally { setBusy(false); }
  }

  if (!key || (!current && !currentMessage)) return null;
  if (!stored && !currentMessage) return null;
  return <Card>
    <AppText variant="bodyStrong" color={colors.text}>{t('describe.savedTitle')}</AppText>
    {text ? <AppText>{text}</AppText> : null}
    {stored ? <>
      <AppText variant="secondary" color={colors.muted}>{t('describe.noted')}</AppText>
      <Button variant="outline" label={t(busy ? 'describe.deleting' : 'describe.deleteSaved')} disabled={busy} onPress={() => { void remove(); }} />
    </> : null}
    {currentMessage ? <AppText variant="secondary" color={stored ? colors.caution : colors.text}>{currentMessage}</AppText> : null}
  </Card>;
}
