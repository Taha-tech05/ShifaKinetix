import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { IconTile } from '../components/IconTile';
import { Screen } from '../components/Screen';
import { useServer } from '../server/connection';
import { homeRouteFor } from '../server/roleRoutes';
import { useT } from '../store/settings';
import { HelperCallout, OfflineBanner } from '../ui/feedback';
import { useTheme } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';

/** Sign up. Never sends a role: a patient by default, or the invite code lets the SERVER decide. Demo only, not for real patients. */
export default function Register() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { status, error, errorKey, baseUrl, register } = useServer();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [staff, setStaff] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const busy = status === 'connecting';

  const submit = async () => {
    await register(baseUrl, { email, password, displayName, inviteCode: staff ? inviteCode : undefined });
    const { identity } = useServer.getState();
    if (identity) router.replace(homeRouteFor(identity.role));
  };

  const field = (label: string, value: string, onChange: (v: string) => void, icon: keyof typeof Ionicons.glyphMap,
    extra: Record<string, unknown> = {}) => (
    <View style={styles.field}>
      <AppText variant="bodyStrong" color={colors.text}>{label}</AppText>
      <View style={styles.input}>
        <Ionicons name={icon} size={22} color={colors.muted} />
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false}
          style={styles.text} {...extra} />
      </View>
    </View>
  );

  return (
    <Screen
      onBack={() => router.replace('/login' as never)}
      footer={<Button label={busy ? t('register.creating') : t('register.submit')} disabled={busy} onPress={submit} />}
    >
      <IconTile icon="person-add-outline" tone="teal" />
      <OfflineBanner />
      <View style={styles.head}>
        <AppText variant="h1" color={colors.text}>{t('register.title')}</AppText>
        <AppText variant="body" color={colors.muted}>{t('register.subtitle')}</AppText>
      </View>
      <Card style={styles.form}>
        {field(t('register.email'), email, setEmail, 'mail-outline', { keyboardType: 'email-address' })}
        {field(t('register.password'), password, setPassword, 'key-outline', { secureTextEntry: true })}
        <AppText variant="body" color={colors.muted}>{t('register.passwordRule')}</AppText>
        {field(t('register.displayName'), displayName, setDisplayName, 'person-outline', { autoCapitalize: 'words' })}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t('register.staffToggle')}
          accessibilityState={{ checked: staff }}
          onPress={() => setStaff((v) => !v)}
          style={styles.toggle}
        >
          <Ionicons name={staff ? 'checkbox' : 'square-outline'} size={26} color={colors.accent} />
          <AppText variant="bodyStrong" color={colors.text} style={styles.toggleText}>{t('register.staffToggle')}</AppText>
        </Pressable>
        {staff ? (
          <>
            {field(t('register.inviteCode'), inviteCode, setInviteCode, 'ticket-outline')}
            <AppText variant="body" color={colors.muted}>{t('register.inviteHint')}</AppText>
          </>
        ) : null}
        {error ? (
          <HelperCallout icon="alert-circle-outline" text={errorKey ? t(errorKey.key, { status: errorKey.status ?? '' }) : error} />
        ) : null}
      </Card>
      <View style={styles.row}>
        <AppText variant="body" color={colors.muted}>{t('register.haveAccount')}</AppText>
        <Button variant="text" fullWidth={false} label={t('register.signIn')} onPress={() => router.replace('/login' as never)} />
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  head: { gap: 4 },
  form: { gap: 16 },
  field: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  input: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, minHeight: 48, fontSize: 16, color: colors.text, textAlign: 'auto' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  toggleText: { flex: 1 },
});
