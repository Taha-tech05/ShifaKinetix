import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { Button } from '../../../components/Button';
import { caseName } from '../../../doctor/DoctorPage';
import { DoctorReportScreen } from '../../../reports/DoctorReportScreen';
import type { DoctorReportAccess } from '../../../reports/doctorReport';
import { DoctorRequired, useDoctorApi } from '../../../server/doctorAccess';
import { useServer } from '../../../server/connection';
import { useT } from '../../../store/settings';
import { spacing } from '../../../theme';
import { useTheme } from '../../../ui/ThemeProvider';

/** The doctor report of the chosen case, fed by the server's doctor-report endpoint with the role the SERVER reported. */
export default function DoctorReportRoute() {
  const { colors } = useTheme();
  const doctor = useDoctorApi();
  const t = useT();
  const id = useServer((s) => s.lookupId);
  const api = doctor?.api;
  const role = doctor?.identity.role;
  // DoctorReportScreen reloads whenever `access` changes, so it must stay the same object between renders.
  const access = useMemo<DoctorReportAccess | null>(
    () => (api && role && id ? { role, load: () => api.doctorReport(id) } : null),
    [api, role, id],
  );
  const loadAudit = useMemo(() => (api && id ? () => api.audit(id) : undefined), [api, id]);
  if (!doctor || !access) return <DoctorRequired title={t('serverUi.reportTitle')} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.page }}>
      <View style={{ padding: spacing.md, backgroundColor: colors.sheetSurface, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <Button label={t('serverUi.backToCases')} variant="outline" onPress={() => router.back()} />
      </View>
      <DoctorReportScreen access={access} patientName={caseName(id)} loadAudit={loadAudit}
        onOpenChat={() => router.push(`/doctor/threads/${encodeURIComponent(id)}` as never)}
        onOpenAudit={() => router.push('/server/doctor/audit' as never)} />
    </View>
  );
}
