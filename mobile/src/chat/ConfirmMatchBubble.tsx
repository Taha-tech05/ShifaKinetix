import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';
import type { ChatQuestion, MatchResult } from './types';

interface Props {
  question: ChatQuestion;
  /** What the patient typed, shown exactly. */
  rawText: string;
  /** The result of matching the text to an option. Produced elsewhere: this component only shows it (no matcher in this UI work). */
  match: MatchResult;
  /** Yes: the matched option is confirmed (host sends source write_in_confirmed). */
  onConfirm: (optionId: string) => void;
  /** Change: go back to the options. */
  onChange: () => void;
  /** None of these: the answer is unknown (host sends source write_in_unmatched). */
  onNone: () => void;
  /** Red-flag hit: the escalation prompt buttons. */
  onSos?: () => void;
  onTalkDoctor?: () => void;
}

/**
 * "Did you mean this?" for free text. Yes / Change / None of these.
 *  - redFlagHit: shows only the escalation prompt (see a doctor now, SOS, talk to a doctor) and nothing else: the normal flow is bypassed.
 *  - Red-flag questions always need the confirm, and the confirm is an explicit tap on the matched option itself.
 *  - Text that matched no option offers only Change and None of these.
 */
export function ConfirmMatchBubble({ question, rawText, match, onConfirm, onChange, onNone, onSos, onTalkDoctor }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const done = useRef(false);
  const once = (f: () => void) => () => {
    if (done.current) return; // a double tap answers once
    done.current = true;
    f();
  };

  if (match.redFlagHit) {
    return (
      <View style={[styles.bubble, { backgroundColor: colors.dangerTint, borderColor: colors.danger }]} accessible={false}>
        <Text style={[font.body, styles.title, { color: colors.text }]} accessibilityRole="header">
          {t('urgent.title')}
        </Text>
        <View style={styles.row}>
          <Chip large tone="warn" label={t('sos.call')} icon="call-outline" onPress={onSos} />
          <Chip large label={t('urgent.doctor')} icon="medkit-outline" onPress={onTalkDoctor} />
        </View>
      </View>
    );
  }

  const option = match.optionId ? question.options.find((o) => o.id === match.optionId) : undefined;
  const redFlagQuestion = question.type === 'red_flag';
  return (
    <View style={[styles.bubble, { backgroundColor: colors.bubble, borderColor: colors.glassBorder }]}>
      <Text style={[font.caption, { color: colors.muted }]}>{`“${rawText}”`}</Text>
      {option ? (
        <>
          <Text style={[font.body, styles.title, { color: colors.text }]}>{t('chat.confirmTitle')}</Text>
          <View style={styles.row}>
            {/* red-flag: the confirm IS the matched option, so the tap is explicit */}
            <Chip large selected label={redFlagQuestion ? option.label : `${t('chat.confirmYes')}: ${option.label}`} onPress={once(() => onConfirm(option.id))} />
            <Chip large label={t('chat.confirmChange')} onPress={once(onChange)} />
            <Chip large label={t('chat.confirmNone')} onPress={once(onNone)} />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <Chip large label={t('chat.confirmChange')} onPress={once(onChange)} />
          <Chip large label={t('chat.confirmNone')} onPress={once(onNone)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 8, maxWidth: '100%' },
  title: { fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
