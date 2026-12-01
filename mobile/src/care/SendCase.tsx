// "Send my answers to the doctor" for a safe or unclear assessment (SD-3). It says "sent" only when the server says so, and never
// that a doctor has seen it. If the server finds a red flag it is not "sent": the stop takes over (server/serverStop.ts).
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import type { TKey } from '../i18n';
import { recordServerGate } from '../server/serverStop';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { BotBubble } from '../ui/chat';
import { careError } from './careError';
import { careErrorKey } from './careText';
import { getSendState, sendCase } from './caseSendApi';
import type { SendState } from './caseSendApi';

interface Props {
  api: ApiClient | null;
  /** The assessment the server has confirmed. Null or undefined: nothing can be sent. */
  intakeId: string | null | undefined;
  /** Called when the server has the case with a doctor (sent or replied), so the conversation can be shown. */
  onSent?: () => void;
}

export function SendCase({ api, intakeId, onSent }: Props) {
  const t = useT();
  const [known, setKnown] = useState<{ id: string; state: SendState } | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<TKey | null>(null);
  const state = known && known.id === intakeId ? known.state : null;
  const withDoctor = state === 'sent' || state === 'replied';

  useEffect(() => {
    if (!api || !intakeId) return;
    let live = true;
    // a server without this route, or no connection: nothing is claimed, and the button reports its own failure when tapped
    getSendState(api, intakeId).then((r) => { if (live) setKnown({ id: intakeId, state: r.state }); }).catch(() => undefined);
    return () => { live = false; };
  }, [api, intakeId]);
  useEffect(() => { if (withDoctor) onSent?.(); }, [withDoctor, onSent]);

  if (!api || !intakeId) return null;
  const send = async () => {
    if (sending) return;
    setSending(true);
    setProblem(null);
    try {
      const result = await sendCase(api, intakeId);
      // only a red flag is recorded here (complete: false): sending can never clear or soften a stop
      recordServerGate(intakeId, result.gate, false);
      setKnown({ id: intakeId, state: result.state });
      if (result.state === 'not_sent') setProblem('connectDoctor.notListed');
    } catch (e) { setProblem(careErrorKey(careError(e))); } finally { setSending(false); }
  };

  return (
    <View style={styles.stack}>
      {withDoctor ? <BotBubble><AppText variant="bodyStrong" accessibilityRole="alert">{t('connectDoctor.sent')}</AppText></BotBubble> : null}
      {state === 'escalated' ? <BotBubble tone="alert"><AppText variant="bodyStrong" accessibilityRole="alert">{t('urgent.title')}</AppText></BotBubble> : null}
      {state === null || state === 'not_sent'
        ? <Button label={t(sending ? 'care.sending' : 'connectDoctor.send')} disabled={sending} onPress={() => { void send(); }} /> : null}
      {problem ? <BotBubble tone="caution"><AppText variant="body" accessibilityRole="alert">{t(problem)}</AppText></BotBubble> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 10 } });
