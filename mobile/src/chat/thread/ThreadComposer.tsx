// The message box under a conversation. What sending does is the screen's own business (the AI chat posts a message; the doctor
// saves a draft and then confirms it). `extras` holds a screen's own additions, such as the doctor's attachment buttons.
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { MIN_TAP } from '../../theme';
import { useTheme } from '../../ui/ThemeProvider';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sendLabel: string;
  inputLabel: string;
  placeholder?: string;
  busy?: boolean;
  /** Set when nothing can be written now: the sentence says why, and the box and Send are off. */
  offReason?: string | null;
  maxLength?: number;
  extras?: React.ReactNode;
}

export function ThreadComposer({ value, onChange, onSend, sendLabel, inputLabel, placeholder, busy = false, offReason = null, maxLength = 2000, extras }: Props) {
  const { colors } = useTheme();
  const off = !!offReason;
  return (
    <View style={styles.stack}>
      {offReason ? <AppText variant="secondary" color={colors.muted}>{offReason}</AppText> : null}
      <TextInput
        value={value} onChangeText={onChange} multiline maxLength={maxLength} editable={!busy && !off}
        accessibilityLabel={inputLabel} placeholder={placeholder} placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
      />
      {extras}
      <Button label={sendLabel} disabled={busy || off || !value.trim()} onPress={onSend} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  input: { minHeight: MIN_TAP, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, textAlignVertical: 'top' },
});
