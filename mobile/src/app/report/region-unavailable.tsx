import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { BotBubble } from '../../ui/chat';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';

/**
 * A region whose safety check is not enabled yet (regions/registry.ts). The flow stops here.
 * This is NOT a gate verdict and NOT an emergency decision: no red flag was found, because nothing was checked. It only says that
 * this area cannot be checked in the demo. No questions, no movements, no narrowing, no exercises, no AI. The doctor button says it is
 * not available in this demo (there is no booking path yet). Rescue 1122 and the SOS button stay available.
 */
export default function RegionUnavailable() {
  const t = useT();
  const { colors } = useTheme();
  useSceneStep({ stepKey: 'region-unavailable', mode: 'caution', progress: { label: t('regionUnavailable.title'), value: 1 } });
  const chooseAnother = () => {
    useSession.getState().setSelection(null);
    router.replace('/report/body');
  };
  return (
    <SceneSheetContent contentKey="region-unavailable">
      <BotBubble tone="caution" label={t('regionUnavailable.title')}>
        <View style={styles.row}>
          <Ionicons name="information-circle-outline" size={28} color={colors.cautionBase} />
          <AppText variant="bodyStrong" color={colors.text} style={styles.title} accessibilityRole="header">
            {t('regionUnavailable.title')}
          </AppText>
        </View>
        <AppText variant="body" color={colors.text}>{t('regionUnavailable.body')}</AppText>
        <AppText variant="secondary" color={colors.muted}>{t('regionUnavailable.notEmergency')}</AppText>
      </BotBubble>
      <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => Linking.openURL('tel:1122')} />
      <Button label={t('regionUnavailable.doctorUnavailable')} variant="outline" disabled onPress={() => undefined} />
      <Button label={t('regionUnavailable.change')} variant="outline" onPress={chooseAnother} />
    </SceneSheetContent>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1 },
});
