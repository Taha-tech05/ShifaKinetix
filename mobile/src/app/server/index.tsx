import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Problem, ServerScreen } from '../../server/ServerScreen';
import { useServer } from '../../server/connection';
import { routeForRole } from '../../server/roleRoutes';
import { useT } from '../../store/settings';
import { radius, spacing } from '../../theme';
import { useMemo } from 'react';
import { useTheme } from '../../ui/ThemeProvider';
import type { Palette } from '../../ui/theme';

/** Connect to Person C's server. One tap signs in to a fixed demo account; the role shown is what the server reports. */
export default function ServerConnection() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { status, baseUrl, identity, error, signInDemo, connectWithToken, setBaseUrl, disconnect } = useServer();
  const [showDev, setShowDev] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [token, setToken] = useState('');
  const t = useT();
  const roleName = (role: string) => t(role === 'doctor' ? 'serverUi.roleDoctor' : role === 'patient' ? 'serverUi.rolePatient' : 'serverUi.rolePhysio');
  const busy = status === 'connecting';
  const connected = status === 'connected' && identity !== null;
  /** After the demo doctor sign-in: the dashboard of the role the SERVER confirmed (a patient stays here). */
  const openDashboard = () => {
    const role = useServer.getState().identity?.role;
    if (role && role !== 'patient') router.push(routeForRole(role, true) as never);
  };

  return (
    <ServerScreen title={t('serverUi.connectionTitle')}>
      {connected ? (
        <Card>
          <Pressable testID="dev-server-options" accessible={false} onLongPress={() => setShowDev((v) => !v)}>
            <AppText variant="bodyStrong" color={colors.text}>{t('serverUi.connected')}</AppText>
          </Pressable>
          <AppText>{t('serverUi.signedInAs', { id: identity.id, role: roleName(identity.role) })}</AppText>
          <AppText variant="secondary" color={colors.muted}>{baseUrl}</AppText>
          {identity.role !== 'patient' ? (
            <>
              <Button label={t('serverUi.openDashboard', { role: roleName(identity.role) })} onPress={() => router.push(routeForRole(identity.role, true) as never)} />
              <Button label={t('serverUi.latestCases')} variant="outline" onPress={() => router.push('/server/doctor' as never)} />
            </>
          ) : showDev ? (
            // developer only (long press on "Connected"): patients never need these, the upload is automatic
            <>
              <Button label={t('serverUi.patientReport')} onPress={() => router.push('/server/report' as never)} />
              <Button label={t('serverUi.syncStatus')} variant="outline" onPress={() => router.push('/server/sync' as never)} />
            </>
          ) : null}
          <Button label={t('serverUi.disconnect')} variant="text" onPress={disconnect} />
        </Card>
      ) : (
        <Card>
          {/* Developer only: a long press shows the server address and the access token option. */}
          <Pressable testID="dev-server-options" accessible={false} onLongPress={() => { setShowDev((v) => !v); setShowToken(false); setToken(''); }}>
            <AppText variant="bodyStrong" color={colors.text}>{t('serverUi.notConnected')}</AppText>
          </Pressable>
          <AppText variant="secondary" color={colors.muted}>
            {t('serverUi.worksOffline')}
          </AppText>
          {showDev ? (
            <View style={styles.field}>
              <AppText variant="secondary" color={colors.text} style={styles.label}>{t('serverUi.apiAddress')}</AppText>
              <TextInput accessibilityLabel={t('serverUi.apiAddress')} value={baseUrl} onChangeText={setBaseUrl} placeholder="http://10.0.2.2:8000"
                editable={!busy} autoCapitalize="none" autoCorrect={false} style={styles.input} />
            </View>
          ) : null}
          <Button label={t('serverUi.signInPatient')} disabled={busy || !baseUrl.trim()} onPress={() => void signInDemo('patient')} />
          <Button label={t('serverUi.signInDoctor')} variant="outline" disabled={busy || !baseUrl.trim()} onPress={() => void signInDemo('doctor').then(openDashboard)} />
          {busy ? <AppText accessibilityRole="alert">{t('serverUi.contacting')}</AppText> : null}
          {showDev ? <Button label={t(showToken ? 'serverUi.hideToken' : 'serverUi.useToken')} variant="text" onPress={() => setShowToken((v) => !v)} /> : null}
          {showToken ? (
            <>
              <View style={styles.field}>
                <AppText variant="secondary" color={colors.text} style={styles.label}>{t('serverUi.accessToken')}</AppText>
                <TextInput accessibilityLabel={t('serverUi.accessToken')} value={token} onChangeText={setToken} placeholder={t('serverUi.tokenHint')}
                  editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} style={styles.input} />
              </View>
              <Button label={t('serverUi.connectToken')} variant="outline" disabled={busy || !baseUrl.trim() || !token.trim()}
                onPress={() => void connectWithToken(baseUrl, token).then(() => setToken(''))} />
            </>
          ) : null}
        </Card>
      )}
      <Problem text={error} />
    </ServerScreen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  field: { gap: 4 },
  label: { fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: radius.card, paddingHorizontal: spacing.md, backgroundColor: colors.surface },
});
