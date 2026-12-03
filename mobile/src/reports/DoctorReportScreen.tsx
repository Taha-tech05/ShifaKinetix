import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Page, useSafetyStyles } from '../components/SafetyUI';
import { movementsFor } from '../movement/regionMovements';
import { REGIONS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { useT } from '../store/settings';
import { DoctorDescription } from './DoctorDescription';
import { useTheme } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';
import { authorizedReport, DoctorReport, DoctorReportAccess } from './doctorReport';

type T = ReturnType<typeof useT>;

/** The server writes an unsure answer as "Not sure" (or, from older data, "unknown"); it is always shown as "Not sure", never as no. */
export function factValue(value: string, t: T): string {
  const v = value.trim().toLowerCase();
  return v === 'unknown' || v === 'not sure' || v === 'unsure' ? t('doctorReport.notSure') : value;
}
const regionName = (key: string) => key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const list = (items: string[]) => items.join(', ');
const factLabel = (label: string, t: T) => label.startsWith('App answer ') ? t('doctorAudit.additionalAnswer') : label;

// Integration component, deliberately absent from the patient Router routes.
// The SERVER enforces the doctor role (and ApiClient.doctorReport re-checks /auth/me); this client check is not security.
export function DoctorReportScreen({ access }: { access: DoctorReportAccess }) {
  const styles = useSafetyStyles();
  const t = useT();
  return <Page>
    <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.title')}</Text>
    <DoctorReportContent access={access} />
  </Page>;
}

/** The report without its page and title, so the doctor's conversation can show it in place. */
export function DoctorReportContent({ access }: { access: DoctorReportAccess }) {
  const styles = useSafetyStyles();
  const t = useT();
  const { colors } = useTheme();
  const extra = useMemo(() => makeStyles(colors), [colors]);
  const [loaded, setLoaded] = useState<{ access: DoctorReportAccess; report: DoctorReport } | null>(null);
  const [failed, setFailed] = useState<DoctorReportAccess | null>(null);
  useEffect(() => {
    if (access.role !== 'doctor') return undefined; // nothing is requested for any other role
    let active = true;
    void authorizedReport(access).then((report) => { if (active) { setLoaded({ access, report }); setFailed(null); } })
      .catch(() => { if (active) { setLoaded(null); setFailed(access); } });
    return () => { active = false; };
  }, [access]);
  // Prevent even a single render of the previous report after role/session changes.
  const report = access.role === 'doctor' && loaded?.access === access ? loaded.report : null;
  const error = access.role !== 'doctor' || failed === access;

  return <>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{t('doctorReport.error')}</Text> : null}
    {!report && !error ? <Text accessibilityLabel={t('doctorReport.loading')} style={styles.body}>{t('doctorReport.loading')}</Text> : null}
    {report ? <ReportBody report={report} t={t} styles={styles} extra={extra} /> : null}
  </>;
}

function ReportBody({ report, t, styles, extra }: {
  report: DoctorReport; t: T; styles: ReturnType<typeof useSafetyStyles>; extra: ReturnType<typeof makeStyles>;
}) {
  const { gate } = report;
  // sources, ids, scores and reference text are one tap away: the page itself holds what a doctor reads first
  const [details, setDetails] = useState(false);
  const verdictLook = gate.verdict === 'RED_FLAG' ? extra.urgent : gate.verdict === 'CLARIFY' ? extra.unsure : extra.clear;
  const verdictWords = t(gate.verdict === 'RED_FLAG' ? 'serverUi.chipUrgent' : gate.verdict === 'CLARIFY' ? 'serverUi.chipNotSure' : 'serverUi.chipSafe');
  const stopped = gate.verdict !== 'SAFE' || report.downstream === 'blocked_by_gate';
  const noTable = !stopped && (report.downstream === 'no_condition_table' || report.differential.length === 0);
  const ranked = !stopped && !noTable;
  const narrowing = stopped ? null : report.narrowing;
  // in most regions nobody moves: there the muscles come from the fixed muscle questions, and the wording must say so
  const key = report.region && report.region in REGIONS ? (report.region as RegionKey) : null;
  const fromQuestions = key !== null && movementsFor(key).length === 0;
  return <>
    <View style={styles.card} accessible accessibilityLabel={`${t('doctorReport.demoOnly')} ${t('doctorReport.draft')}`}>
      {report.region ? <Text style={styles.heading}>{t('doctorReport.region', { region: regionName(report.region) })}</Text> : null}
      <View style={[extra.chip, verdictLook]}><Text style={extra.chipText}>{verdictWords}</Text></View>
      {details ? <>
        <Text style={styles.caption}>{t('doctorReport.intake', { id: report.intakeId })}</Text>
        <Text style={styles.caption}>{t('doctorReport.gateVerdict', { verdict: gate.verdict })}{gate.level ? ` · ${t('doctorReport.gateLevel', { level: gate.level })}` : ''}</Text>
      </> : null}
      <Text style={styles.caption}>{t('doctorReport.draft')}</Text>
      <Text style={styles.caption}>{t('doctorReport.demoOnly')}</Text>
    </View>

    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.gateTitle')}</Text>
      {gate.firedRules.length === 0 ? <Text style={styles.body}>{t('doctorReport.noRules')}</Text> : <>
        <Text style={styles.caption}>{t('doctorReport.firedRules')}</Text>
        {gate.firedRules.map((rule) => <View key={rule.ruleId} style={extra.item}>
          <Text style={styles.body}>{rule.reason}</Text>{details ? <Text style={styles.caption}>{rule.source}</Text> : null}
        </View>)}
      </>}
    </View>

    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.factsTitle')}</Text>
      {report.facts.map((fact, i) => <View key={i} style={extra.fact}>
        <Text style={styles.caption}>{factLabel(fact.label, t)}</Text>
        <Text style={styles.body}>{factValue(fact.value, t)}</Text>
        {details && factLabel(fact.label, t) !== fact.label ? <Text style={styles.caption}>{fact.label}</Text> : null}
      </View>)}
    </View>

    <DoctorDescription description={report.description} lateHits={report.lateHits} />

    {stopped ? <View style={styles.card}><Text style={styles.body}>{t('doctorReport.blocked')}</Text></View> : <>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.narrowingTitle')}</Text>
        <Text style={styles.caption}>{t(fromQuestions ? 'doctorReport.narrowingHintQuestions' : 'doctorReport.narrowingHint')}</Text>
        {narrowing && narrowing.candidates.length > 0 ? <>
          {narrowing.cluster ? <Text style={styles.body}>{t(fromQuestions ? 'doctorReport.clusterQuestions' : 'doctorReport.cluster')}</Text> : null}
          {narrowing.candidates.map((c) => <View key={c.muscleId} style={extra.item}>
            <Text style={styles.body}>{regionName(c.muscleId)}</Text>{details ? <Text style={styles.caption}>{c.reason}</Text> : null}
          </View>)}
        </> : <Text style={styles.body}>{t(fromQuestions ? 'doctorReport.narrowingNoneQuestions' : 'doctorReport.narrowingNone')}</Text>}
        {report.movementsNotUsed && report.movementsNotUsed.length > 0
          ? <Text style={styles.caption}>{t('doctorReport.movementsNotUsed', { list: list(report.movementsNotUsed) })}</Text> : null}
      </View>

      {noTable ? <View style={styles.card} accessibilityRole="summary">
        <Text style={styles.body}>{t('doctorReport.noTable')}</Text>
      </View> : null}

      {ranked ? <>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.differentialTitle')}</Text>
          <Text style={styles.caption}>{t('doctorReport.differentialHint')}</Text>
          {report.differential.map((item, i) => <View key={item.conditionId ?? i} style={[extra.item, item.flagged && extra.danger]}
            accessible accessibilityLabel={`${t('doctorReport.rank', { n: item.rank ?? i + 1 })}. ${item.flagged ? `${t('doctorReport.danger')}. ` : ''}${item.condition}`}>
            {item.flagged ? <Text style={extra.dangerText}>{t('doctorReport.danger')}</Text> : null}
            <Text style={styles.body}>{`${item.rank ?? i + 1}. ${item.condition}`}</Text>
            <Text style={styles.body}>{item.reason}</Text>
            {details ? <>
            <Text style={styles.caption}>{t('doctorReport.source', { source: item.source })}</Text>
            {typeof item.score === 'number' ? <Text style={styles.caption}>{t('doctorReport.score', { score: item.score })}</Text> : null}
            {item.matchedFacts?.length ? <Text style={styles.caption}>{t('doctorReport.matched', { list: list(item.matchedFacts) })}</Text> : null}
            {item.contradictedFacts?.length ? <Text style={styles.caption}>{t('doctorReport.contradicted', { list: list(item.contradictedFacts) })}</Text> : null}
            {item.unknownFacts?.length ? <Text style={styles.caption}>{t('doctorReport.unknown', { list: list(item.unknownFacts) })}</Text> : null}
            </> : null}
          </View>)}
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.writeUpTitle')}</Text>
          <Text style={styles.caption}>{t('doctorReport.aiLabel')}</Text>
          <Text style={styles.caption}>{t('doctorReport.writeUpAid')}</Text>
          {report.muscleNote ? <Text style={styles.body}>{report.muscleNote}</Text> : null}
        </View>

        {details && report.evidence && report.evidence.items.length > 0 ? <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.evidenceTitle')}</Text>
          <Text style={styles.caption}>{report.evidence.label}</Text>
          {report.evidence.items.map((it) => <View key={it.conditionId} style={extra.item}>
            {it.passages.map((p) => <View key={p.chunkId}>
              <Text style={styles.caption}>{p.title}</Text>
              <Text style={styles.body}>{p.quote}</Text>
              <Text style={styles.caption}>{p.source}</Text>
            </View>)}
          </View>)}
          {report.evidence.attribution.map((line, i) => <Text key={i} style={styles.caption}>{t('doctorReport.credit', { line })}</Text>)}
        </View> : null}
      </> : null}
    </>}
    <Button variant="outline" label={t(details ? 'doctorReport.hideDetails' : 'doctorReport.showDetails')} onPress={() => setDetails((d) => !d)} />
  </>;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  item: { gap: 4, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.lineStrong },
  fact: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.lineStrong },
  chip: { alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 2, backgroundColor: colors.surface },
  chipText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  urgent: { borderColor: colors.danger, backgroundColor: colors.dangerTint },
  unsure: { borderColor: colors.cautionBase, backgroundColor: colors.cautionTint },
  clear: { borderColor: colors.safe },
  danger: { borderStartWidth: 4, borderStartColor: colors.danger, backgroundColor: colors.dangerTint, paddingHorizontal: 12, borderRadius: 12 },
  dangerText: { color: colors.danger, fontWeight: '800', fontSize: 14 },
});
