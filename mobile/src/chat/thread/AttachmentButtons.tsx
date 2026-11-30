// Placeholders for the doctor's image and voice options. They are visibly off and do nothing: no picker, no microphone, no
// permission, no upload. A real version needs server support and a privacy decision (docs/pending.md SD-11).
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { useT } from '../../store/settings';

const nothing = () => undefined;

export function AttachmentButtons() {
  const t = useT();
  return (
    <View style={styles.stack}>
      <Button variant="outline" disabled label={t('doctorThreads.attachImage')} onPress={nothing} />
      <Button variant="outline" disabled label={t('doctorThreads.attachVoice')} onPress={nothing} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 8 } });
