// DEV ONLY (EXPO_PUBLIC_DEV_ANIM=1): demo of the new chat UI (src/chat) built from fixtures. No backend, no gate, nothing is saved.
// Without the flag this route redirects home and nothing links to it. Link: /dev/chat
import { Redirect } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatProgress } from '../../chat/ChatProgress';
import { ChatSheet } from '../../chat/ChatSheet';
import type { PendingMatch } from '../../chat/ChatSheet';
import { chatFixtures } from '../../chat/fixtures/chatFixtures';
import type { AnswerEvent, ChatMessage, ChatQuestion, MatchResult } from '../../chat/types';
import { useT } from '../../store/settings';
import { GradientBackground } from '../../ui/GradientBackground';
import { useTheme, useThemePref } from '../../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../../ui/theme';

const ENABLED = process.env.EXPO_PUBLIC_DEV_ANIM === '1';

/**
 * DEMO STUB, NOT A MATCHER: the real matching of free text is not part of this UI work. This only lets the demo show the confirm bubble:
 * a few words trigger the red-flag escalation prompt, an option label found in the text is offered for confirmation, anything else matches nothing.
 */
function demoMatch(q: ChatQuestion, text: string): MatchResult {
  const lower = text.toLowerCase();
  if (/chest|can't breathe|cannot breathe/.test(lower)) return { optionId: null, confidence: 1, needsConfirm: false, redFlagHit: true };
  const hit = q.options.find((o) => lower.includes(o.label.toLowerCase()));
  return { optionId: hit?.id ?? null, confidence: hit ? 0.6 : 0, needsConfirm: true, redFlagHit: false };
}

function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.toggle, { borderColor: colors.lineStrong, backgroundColor: on ? colors.accentFill : colors.controlFill }]}
    >
      <Text style={[font.caption, { color: on ? colors.onAccent : colors.text, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

export default function ChatDemo() {
  const { colors, scheme } = useTheme();
  const setPref = useThemePref((s) => s.setPref);
  const t = useT();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [compact, setCompact] = useState(false);
  const [short, setShort] = useState(false); // the sheet collapsed by "See the body"
  const [pending, setPending] = useState<PendingMatch | null>(null);
  const [log, setLog] = useState('');

  const question = chatFixtures[index] ?? null;
  const sheetHeight = Math.round(height * (short ? 0.18 : 0.6));
  const label = useMemo(() => (question ? question.options.reduce<Record<string, string>>((m, o) => ({ ...m, [o.id]: o.label }), {}) : {}), [question]);

  if (!ENABLED) return <Redirect href="/" />;

  const advance = (q: ChatQuestion, answerText: string, event: AnswerEvent) => {
    setLog(`${event.source} · option=${event.optionId ?? 'none'} · raw=${event.rawText ?? 'none'} → ${event.optionId === null ? 'unknown' : 'answered'}`);
    setMessages((m) => [...m, { id: `${q.id}:q`, role: 'assistant', text: q.text, label: q.label }, { id: `${q.id}:a`, role: 'user', text: answerText }]);
    setPending(null);
    setShort(false);
    setIndex((i) => i + 1);
  };
  const onAnswer = (e: AnswerEvent) => {
    if (!question) return;
    advance(question, e.source === 'not_sure' ? t('chat.notSure') : e.source === 'skip' ? t('chat.skip') : (label[e.optionId ?? ''] ?? ''), e);
  };

  return (
    <View style={styles.root}>
      <GradientBackground />
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Text style={[font.title, { color: colors.text }]}>Chat UI demo (fixtures)</Text>
        <Text style={[font.caption, { color: colors.muted }]}>PLACEHOLDER content, awaiting clinician review. Red-flag free text is ON here.</Text>
        <View style={styles.toggles}>
          <Toggle label={scheme === 'dark' ? 'Light' : 'Dark'} on={false} onPress={() => setPref(scheme === 'dark' ? 'light' : 'dark')} />
          <Toggle label="Compact" on={compact} onPress={() => setCompact((c) => !c)} />
          <Toggle label="Sheet short" on={short} onPress={() => setShort((s) => !s)} />
          <Toggle
            label="Restart"
            on={false}
            onPress={() => {
              setIndex(0);
              setMessages([]);
              setPending(null);
              setLog('');
            }}
          />
        </View>
        {log ? <Text style={[font.caption, { color: colors.text }]}>{log}</Text> : null}
      </View>
      {/* stands in for the 3D body: the sheet is translucent over it */}
      <View style={[styles.sheet, { height: sheetHeight, borderColor: colors.glassBorder }]}>
        <View style={styles.progress}>
          <ChatProgress value={Math.min(1, index / chatFixtures.length)} label={`${Math.min(index + 1, chatFixtures.length)} / ${chatFixtures.length}`} />
        </View>
        <ChatSheet
          messages={messages}
          question={question}
          compact={compact}
          freeTextOnRedFlag
          pendingMatch={pending}
          onAnswer={onAnswer}
          onWriteIn={(raw) => question && setPending({ rawText: raw, result: demoMatch(question, raw) })}
          onConfirmMatch={(optionId) => question && pending && advance(question, label[optionId] ?? '', { questionId: question.id, optionId, source: 'write_in_confirmed', rawText: pending.rawText })}
          onChangeMatch={() => setPending(null)}
          onNoneMatch={() => question && pending && advance(question, pending.rawText, { questionId: question.id, optionId: null, source: 'write_in_unmatched', rawText: pending.rawText })}
          onSos={() => setLog('SOS pressed (demo)')}
          onTalkDoctor={() => setLog('Talk to a doctor pressed (demo)')}
          onSeeBody={() => setShort(true)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 16, gap: 6 },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', start: 0, end: 0, bottom: 0, borderTopStartRadius: 28, borderTopEndRadius: 28, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  progress: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
});
