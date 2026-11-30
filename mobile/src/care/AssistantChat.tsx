import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConversationView } from '../chat/thread/ConversationView';
import { ThreadComposer } from '../chat/thread/ThreadComposer';
import { canCheckTyped } from '../description/localDetector';
import { screenTyped } from '../description/screenTyped';
import { isRegionEnabled, regionKeyOf } from '../regions/registry';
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
  // typing is offered only where typed words can be checked for danger signs, and that is said BEFORE anything is typed
  const checkable = canCheckTyped(regionKeyOf(regionId));
  const ready = !!api && !!intakeId && regionOk && checkable;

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
  if (!checkable) return <Note text={t('care.typedOffArea')} />;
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
    // checked on the phone first: a danger phrase holds the fixed question at once, also when the server cannot be reached
    screenTyped(intakeId, regionId, value);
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
      <ConversationView items={rows.map((r) => ({ id: r.key, mine: r.role === 'patient',
        author: r.role === 'patient' ? t('care.you') : t('care.assistantName'), text: r.text, note: r.aiLabel }))} />
      {error ? <AppText variant="secondary" color={colors.text} accessibilityRole="alert">{t(careErrorKey(error))}</AppText> : null}
      {error?.kind === 'region' ? null : (
        <ThreadComposer value={text} onChange={setText} onSend={() => { void send(); }} busy={busy}
          sendLabel={busy ? t('care.sending') : t('care.send')} inputLabel={t('care.inputLabel')} placeholder={t('care.inputHint')} />
      )}
    </View>
  );
}

function Note({ text }: { text: string }) {
  return <Card tone="gray"><AppText variant="body" accessibilityRole="alert">{text}</AppText></Card>;
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
