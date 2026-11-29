import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { MIN_TAP } from '../theme';
import { isRegionEnabled } from '../regions/registry';
import { useSettings, useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { useTheme } from '../ui/ThemeProvider';
import { getChat, sendChat } from './chatApi';
import type { ChatLang } from './chatApi';
import { CareError, careError } from './careError';
import { careErrorKey } from './careText';
import { savedIntakeRegion } from './phoneAssessment';

interface Row { key: string; role: 'patient' | 'assistant'; text: string; aiLabel?: string }

interface Props {
  /** The patient's server connection, or null when not signed in as a patient. */
  api: ApiClient | null;
  intakeId: string | null;
  /** The intake's own region id. Availability comes from the region registry, never from a hard-coded region. */
  regionId: string | null | undefined;
}

/**
 * The AI chat on the real server API. Only mounted inside SafeGuard (verdict SAFE). It never writes a reply itself: every assistant
 * line comes from the server (already filtered) with the server's own AI label. If the thread escalates, only the fixed urgent
 * message is shown, with no AI text. History is append-only.
 */
export function AssistantChat({ api, intakeId, regionId }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const language = useSettings((s) => s.language) as ChatLang | null;
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [escalated, setEscalated] = useState(false);
  const [error, setError] = useState<CareError | null>(null);
  const counter = useRef(0);
  const regionOk = isRegionEnabled(regionId);
  const ready = !!api && !!intakeId && regionOk;

  const fail = useCallback((e: unknown) => setError(careError(e)), []);

  // Restore what was already said (read only; no retry loop when the server says the area is not available).
  useEffect(() => {
    if (!ready || !api || !intakeId) return;
    let live = true;
    getChat(api, intakeId).then((page) => {
      if (!live) return;
      if (page.status === 'escalated') { setEscalated(true); return; }
      setRows(page.messages.filter((m) => m.role !== 'doctor').map((m) => ({ key: `s${m.id}`, role: m.role as 'patient' | 'assistant', text: m.text })));
    }).catch((e) => { if (live) fail(e); });
    return () => { live = false; };
  }, [ready, api, intakeId, fail]);

  if (!api) return <Note text={t('care.notConnected')} />;
  if (!regionOk) return <Note text={t('care.notAvailable')} />;
  if (!intakeId) return <Note text={t('care.threadNoIntake')} />;

  if (escalated) {
    return (
      <View style={styles.stack}>
        <AppText variant="h2" color={colors.danger} accessibilityRole="header">{t('urgent.title')}</AppText>
        <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
        <Button label={t('scene.connectDoctor')} variant="outline" onPress={() => router.push('/report/doctor')} />
      </View>
    );
  }

  const send = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true); setError(null); setText('');
    const mine: Row = { key: `p${++counter.current}`, role: 'patient', text: value };
    setRows((r) => [...r, mine]);
    try {
      // the region of THIS assessment, not of whatever is picked on the body now: they can differ
      const reply = await sendChat(api, intakeId, value, language ?? undefined, await savedIntakeRegion(intakeId));
      if (reply.escalated || reply.gate.verdict === 'RED_FLAG' || reply.threadStatus === 'escalated') { setEscalated(true); return; }
      setRows((r) => [...r, { key: `a${++counter.current}`, role: 'assistant', text: reply.reply.text, aiLabel: reply.aiLabel }]);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <View style={styles.stack}>
      <AppText variant="secondary">{t('care.assistantIntro')}</AppText>
      {rows.map((r) => (
        <Card key={r.key} tone={r.role === 'assistant' ? 'gray' : undefined}>
          <AppText variant="secondary" color={colors.muted}>{r.role === 'patient' ? t('care.you') : t('care.assistantName')}</AppText>
          <AppText variant="body">{r.text}</AppText>
          {r.aiLabel ? <AppText variant="secondary" color={colors.muted}>{r.aiLabel}</AppText> : null}
        </Card>
      ))}
      {error ? <AppText variant="secondary" color={colors.text} accessibilityRole="alert">{t(careErrorKey(error))}</AppText> : null}
      {error?.kind === 'region' ? null : (
        <View style={styles.stack}>
          <TextInput
            value={text} onChangeText={setText} multiline maxLength={2000} editable={!busy}
            accessibilityLabel={t('care.inputLabel')} placeholder={t('care.inputHint')} placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.lineStrong }]}
          />
          <Button label={busy ? t('care.sending') : t('care.send')} disabled={busy || !text.trim()} onPress={() => { void send(); }} />
        </View>
      )}
    </View>
  );
}

function Note({ text }: { text: string }) {
  return <Card tone="gray"><AppText variant="body" accessibilityRole="alert">{text}</AppText></Card>;
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  input: { minHeight: MIN_TAP, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16 },
});
