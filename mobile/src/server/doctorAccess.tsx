import { router } from 'expo-router';
import { useT } from '../store/settings';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';

import { useServer } from './connection';
import { useRoleApi } from './roleAccess';
import { ServerScreen } from './ServerScreen';
import { useTheme } from '../ui/ThemeProvider';

/** The server connection when the SERVER says this is a doctor, else null. The app's own settings are never consulted. */
export function useDoctorApi() {
  return useRoleApi('doctor');
}

/** What every doctor screen shows to anyone else: nothing loads, nothing is requested. */
export function DoctorRequired({ title }: { title: string }) {
  const { colors } = useTheme();
  const status = useServer((s) => s.status);
  const t = useT();
  return (
    <ServerScreen title={title}>
      <Card>
        <AppText variant="bodyStrong" color={colors.text}>
          {t(status === 'connected' ? 'serverUi.doctorRequired' : 'serverUi.notConnectedLong')}
        </AppText>
        <AppText variant="secondary" color={colors.muted}>{t('serverUi.serverDecides')}</AppText>
        <Button label={t('serverUi.connectionTitle')} onPress={() => router.replace('/server' as never)} />
      </Card>
    </ServerScreen>
  );
}
