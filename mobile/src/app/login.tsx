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
import { useStartChoice } from '../server/startChoice';
import { useSettings, useT } from '../store/settings';
import { HelperCallout, OfflineBanner } from '../ui/feedback';
import { useTheme } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';

/** One sign-in for every role. The server decides the role (shown after /auth/me). Demo only, not for real patients. */
export default function Login() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const signIn = useSettings((s) => s.signIn);
  const { status, error, errorKey, baseUrl, login, setBaseUrl, signInDemo } = useServer();
  const choose = useStartChoice((s) => s.choose);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showServer, setShowServer] = useState(false);
  const busy = status === 'connecting';

  const submit = async () => {
    await login(baseUrl, email, password);
    const { identity } = useServer.getState();
    if (identity) { choose(); router.replace(homeRouteFor(identity.role)); }
  };
  // the demo accounts of a development server (it refuses them unless it was started for development); the SERVER sets the role
  const demo = async (role: 'doctor' | 'patient') => {
    await signInDemo(role);
    const { identity } = useServer.getState();
    if (!identity) return;
    signIn();
    choose();
    router.replace(homeRouteFor(identity.role));
  };

  return (
    <Screen
      onBack={() => router.replace('/language')}
      footer={
        <>
          <Button label={busy ? t('login.signingIn') : t('login.signIn')} disabled={busy} onPress={submit} />
          <Button variant="outline" label={t('login.offline')} disabled={busy} onPress={() => { signIn(); choose(); router.replace('/'); }} />
        </>
      }
    >
      {/* Developer only: a long press shows the server address, so it can be changed without a rebuild. */}
      <Pressable testID="dev-server-options" accessible={false} style={styles.devReveal} onLongPress={() => setShowServer((v) => !v)}>
        <IconTile icon="lock-closed-outline" tone="teal" />
      </Pressable>
      <OfflineBanner />
      <View style={styles.head}>
        <AppText variant="h1" color={colors.text}>{t('login.title')}</AppText>
        <AppText variant="body" color={colors.muted}>{t('login.subtitle')}</AppText>
        <AppText variant="body" color={colors.muted}>{t('login.staffNote')}</AppText>
      </View>
      <Card style={styles.form}>
        <View style={styles.field}>
          <AppText variant="bodyStrong" color={colors.text}>{t('login.email')}</AppText>
          <View style={styles.input}>
            <Ionicons name="mail-outline" size={22} color={colors.muted} />
            <TextInput
              accessibilityLabel={t('login.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={styles.text}
            />
          </View>
        </View>
        <View style={styles.field}>
          <AppText variant="bodyStrong" color={colors.text}>{t('login.password')}</AppText>
          <View style={styles.input}>
            <Ionicons name="key-outline" size={22} color={colors.muted} />
            <TextInput
              accessibilityLabel={t('login.password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              style={styles.text}
            />
          </View>
        </View>
        {error ? (
          <HelperCallout icon="alert-circle-outline" text={errorKey ? t(errorKey.key, { status: errorKey.status ?? '' }) : error} />
        ) : null}
      </Card>
      <Card style={styles.form}>
        <Button variant="outline" icon="medkit-outline" label={t('serverUi.signInDoctor')} disabled={busy} onPress={() => { void demo('doctor'); }} />
        <Button variant="outline" icon="person-outline" label={t('serverUi.signInPatient')} disabled={busy} onPress={() => { void demo('patient'); }} />
      </Card>
      {showServer ? (
        <Card style={styles.form}>
          <AppText variant="bodyStrong" color={colors.text}>{t('login.serverAddress')}</AppText>
          <AppText variant="body" color={colors.muted}>{t('login.serverAddressHint')}</AppText>
          <View style={styles.input}>
            <Ionicons name="server-outline" size={22} color={colors.muted} />
            <TextInput
              accessibilityLabel={t('login.apiAddress')}
              value={baseUrl}
              onChangeText={setBaseUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.text}
            />
          </View>
        </Card>
      ) : null}
      <View style={styles.row}>
        <AppText variant="body" color={colors.muted}>{t('login.noAccount')}</AppText>
        <Button variant="text" fullWidth={false} label={t('login.createAccount')} onPress={() => router.push('/register' as never)} />
      </View>
      <AppText variant="body" color={colors.muted}>{t('login.offlineNote')}</AppText>
      <View style={styles.agree}>
        <Ionicons name="shield-checkmark-outline" size={24} color={colors.accent} />
        <AppText variant="body" color={colors.text} style={styles.agreeText}>
          {t('login.agreePrefix')}
          <AppText
            variant="bodyStrong"
            color={colors.text}
            style={styles.link}
            onPress={() => router.push('/consent')}
            accessibilityRole="link"
          >
            {t('login.consentPage')}
          </AppText>
          {t('login.agreeSuffix')}
        </AppText>
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  devReveal: { alignSelf: 'flex-start' },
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
  agree: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: colors.accentTint,
    borderRadius: 14,
    padding: 12,
  },
  agreeText: { flex: 1 },
  link: { textDecorationLine: 'underline' },
});
