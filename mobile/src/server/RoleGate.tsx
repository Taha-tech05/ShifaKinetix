import { router } from 'expo-router';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Screen } from '../components/Screen';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { useRoleApi } from './roleAccess';

/**
 * Renders children only when the SERVER confirmed this role (useRoleApi). Anyone else, or nobody, sees a plain sign-in card:
 * nothing of the role's screens is rendered, so nothing loads and nothing is requested, not even for a moment.
 */
export function RoleGate({ role, children }: { role: 'doctor' | 'physiotherapist'; children: React.ReactNode }) {
  const allowed = useRoleApi(role);
  const t = useT();
  const { colors } = useTheme();
  if (allowed) return <>{children}</>;
  const name = t(role === 'doctor' ? 'dashboards.roleDoctor' : 'dashboards.rolePhysio');
  return (
    <Screen>
      <Card>
        <AppText variant="bodyStrong" color={colors.text} accessibilityRole="header">{t('dashboards.signInRequired', { role: name })}</AppText>
        <AppText variant="secondary" color={colors.muted}>{t('dashboards.signInBody', { role: name })}</AppText>
        <Button label={t('dashboards.signInButton')} onPress={() => router.replace('/login' as never)} />
      </Card>
    </Screen>
  );
}
