import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Page, useSafetyStyles } from '../components/SafetyUI';
import { AssessmentPanel } from '../doctor/AssessmentPanel';
import { CareBadge } from '../doctor/CareBadge';
import { careColors, careKey } from '../doctor/careLevel';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { DoctorOnlyBadge } from '../ui/feedback';
import { CARD_STAGGER_MS, enterDown } from '../ui/motion';
import { answerChanges, verdictChanges } from '../doctor/auditModel';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';
import { DoctorDescription } from './DoctorDescription';
import { regionLabel } from '../regions/labels';
import type { SubRegionId } from '../regions/types';
import { authorizedReport } from './doctorReport';
import type { DoctorReport, DoctorReportAccess } from './doctorReport';
import { factValue, keyFacts, ruleLine } from './reportModel';
import type { AuditTrail } from './validation';

export { factValue };
const regionName = (key: string) => key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const list = (items: string[]) => items.join(', ');

/** What the screen can do beside showing the report. Each is optional: the report is the same wherever it is shown. */
export interface ReportExtras {
  /** The patient's name, when the screen knows it (the report itself carries none). */
  patientName?: string | null;
  /** Reads the case's audit history, for the "Changes since first check" line. Reading it is recorded by the server as a doctor view. */
  loadAudit?: () => Promise<AuditTrail>;
  onOpenChat?: () => void;
  onOpenAudit?: () => void;
}

// Integration component, deliberately absent from the patient Router routes.
// The SERVER enforces the doctor role (and ApiClient.doctorReport re-checks /auth/me); this client check is not security.
export function DoctorReportScreen({ access, ...extras }: { access: DoctorReportAccess } & ReportExtras) {
  const styles = useSafetyStyles();
  const t = useT();
  return <Page>
    <Text accessibilityRole="header" style={styles.heading}>{t('doctorReport.title')}</Text>
    <DoctorReportContent access={access} {...extras} />
  </Page>;
}

/** The report without its page and title, so the doctor's conversation can show it in place. */
export function DoctorReportContent({ access, ...extras }: { access: DoctorReportAccess } & ReportExtras) {
  const styles = useSafetyStyles();
  const t = useT();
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
    {report ? <ReportBody report={report} extras={extras} /> : null}
  </>;
}

/** A card with a title that folds. Open by default for what a doctor reads first. */
function Section({ title, open: start = true, children, hint }: { title: string; open?: boolean; children: React.ReactNode; hint?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(start);
  const t = useT();
  return (
    <GlassCard airy padding={14} style={sec.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}. ${t(open ? 'doctorUi.collapse' : 'doctorUi.expand')}`}
        onPress={() => setOpen((o) => !o)} style={sec.head}>
        <AppText variant="h3" style={sec.grow} accessibilityRole="header">{title}</AppText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
      </Pressable>
      {open ? <View style={sec.body}>{hint ? <AppText variant="secondary" color={colors.muted}>{hint}</AppText> : null}{children}</View> : null}
    </GlassCard>
  );
}
const sec = StyleSheet.create({
  card: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  grow: { flex: 1 },
  body: { gap: 8 },
});

function ReportBody({ report, extras }: { report: DoctorReport; extras: ReportExtras }) {
  const { colors } = useTheme();
  const t = useT();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const reduceMotion = useReducedMotion();
  const { gate } = report;
  const accent = careColors(careKey(gate.verdict, gate.level), colors).border;
  const [details, setDetails] = useState(false);
  const [audit, setAudit] = useState<AuditTrail | null>(null);
  const load = extras.loadAudit;
  useEffect(() => {
    if (!load) return undefined;
    let active = true;
    void load().then((a) => { if (active) setAudit(a); }).catch(() => { /* the line is simply not shown */ });
    return () => { active = false; };
  }, [load]);
  const stopped = gate.verdict !== 'SAFE' || report.downstream === 'blocked_by_gate';
  const noTable = !stopped && (report.downstream === 'no_condition_table' || report.differential.length === 0);
  const ranked = !stopped && !noTable;
  const facts = keyFacts(report.facts, t);
  const changed = audit ? answerChanges(audit.answerHistory).length : null;
  const flips = audit ? verdictChanges(audit.gateRuns) : null;
  const verdictWords = t(gate.verdict === 'RED_FLAG' ? 'serverUi.chipUrgent' : gate.verdict === 'CLARIFY' ? 'serverUi.chipNotSure' : 'serverUi.chipSafe');
  return <View style={styles.col}>
    <GlassCard airy padding={14} style={[styles.head, { borderStartWidth: 5, borderStartColor: accent }]} accessibilityLabel={`${t('doctorReport.demoOnly')} ${t('doctorReport.draft')}`}>
      <AppText variant="h3" accessibilityRole="header">{extras.patientName?.trim() || t('doctorUi.patient')}</AppText>
      {report.region ? <AppText variant="secondary" color={colors.muted}>{t('doctorReport.region', { region: regionName(report.region) })}</AppText> : null}
      <View style={styles.badges}>
        <CareBadge verdict={gate.verdict} level={gate.level} />
        <AppText variant="bodyStrong">{verdictWords}</AppText>
      </View>
      <AppText variant="secondary" color={colors.muted}>{t('doctorReport.draft')}</AppText>
      <AppText variant="secondary" color={colors.muted}>{t('doctorReport.demoOnly')}</AppText>
    </GlassCard>

    <Section title={t('doctorReport.factsTitle')}>
      {facts.map((f) => (
        <View key={f.id} style={styles.fact}>
          <AppText variant="secondary" color={colors.muted} style={styles.factLabel}>{f.label}</AppText>
          <AppText variant="bodyStrong" color={f.recorded ? colors.text : colors.muted} style={styles.factValue}>{f.value}</AppText>
        </View>
      ))}
      <Section title={t('doctorUi.allAnswers')} open={false}>
        {report.facts.map((fact, i) => <AppText key={i} variant="secondary">{`${fact.label}: ${factValue(fact.value, t)}`}</AppText>)}
      </Section>
    </Section>

    <Section title={t('doctorReport.gateTitle')}>
      {gate.firedRules.length === 0 ? <AppText>{t('doctorReport.noRules')}</AppText> : gate.firedRules.map((rule) => {
        const r = ruleLine(rule, t);
        return <View key={rule.ruleId} style={styles.item}>
          <AppText>{r.reason}</AppText>
        </View>;
      })}
    </Section>
    {details ? <Section title={t('doctorAudit.technicalTitle')}>
      <AppText variant="secondary">{t('doctorReport.intake', { id: report.intakeId })}</AppText>
      <AppText variant="secondary">{t('doctorReport.gateVerdict', { verdict: gate.verdict })}{gate.level ? ` · ${t('doctorReport.gateLevel', { level: gate.level })}` : ''}</AppText>
      {gate.firedRules.map((rule) => <AppText key={rule.ruleId} variant="secondary" color={colors.muted}>{`${rule.ruleId} · ${rule.source}`}</AppText>)}
    </Section> : null}

    {audit && (changed! > 0 || flips! > 0) ? (
      <GlassCard airy padding={14} onPress={extras.onOpenAudit} accessibilityLabel={t('doctorUi.changesTitle')} style={styles.changes}>
        <Ionicons name="git-compare-outline" size={22} color={colors.caution} />
        <View style={styles.grow}>
          <AppText variant="bodyStrong">{t('doctorUi.changesTitle')}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t('doctorUi.changesLine', { answers: changed!, verdicts: flips! })}</AppText>
        </View>
      </GlassCard>
    ) : null}

    <DoctorDescription description={report.description} lateHits={report.lateHits} />

    {report.aiChat && report.aiChat.length > 0 ? <Section title={t('doctorAiChat.title')}>
      <AppText variant="secondary" color={colors.muted}>{t('doctorAiChat.note')}</AppText>
      {report.aiChat.map((m, i) => (
        <AppText key={`${m.at}:${i}`} variant={m.role === 'patient' ? 'bodyStrong' : 'body'}>
          {`${t(m.role === 'patient' ? 'doctorAiChat.patient' : 'doctorAiChat.ai')}: ${m.text}`}
        </AppText>
      ))}
    </Section> : null}

    {report.painTrace ? <Section title={t('doctorTrace.title')}>
      <AppText variant="secondary">{t('doctorTrace.note')}</AppText>
      {report.painTrace.state === 'unknown' ? <AppText>{t('doctorTrace.unknown')}</AppText>
        : report.painTrace.stops.map((stop, i) => {
          const label = stop.regionId && stop.subRegionId
            ? regionLabel(stop.regionId, stop.subRegionId as SubRegionId) : null;
          const possible = (stop.candidates ?? []).map((candidate) => regionLabel(candidate.regionId, candidate.subRegionId as SubRegionId)
            ?? `${candidate.regionId} / ${candidate.subRegionId}`).join(', ');
          return <AppText key={`${stop.seq}:${i}`}>{`${i + 1}. ${label ?? (possible || t('doctorTrace.unresolved'))}`}</AppText>;
        })}
    </Section> : null}

    <AssessmentPanel report={report} />
    {report.movementsNotUsed && report.movementsNotUsed.length > 0
      ? <AppText variant="secondary" color={colors.muted}>{t('doctorReport.movementsNotUsed', { list: list(report.movementsNotUsed) })}</AppText> : null}

    {stopped ? (
      <GlassCard airy padding={14} style={styles.stop}>
        <Ionicons name="warning-outline" size={22} color={colors.caution} />
        <AppText variant="bodyStrong" style={styles.grow}>{t('doctorUi.urgentNoDifferential')}</AppText>
      </GlassCard>
    ) : null}
    {noTable ? <GlassCard airy padding={14}><AppText>{t('doctorReport.noTable')}</AppText></GlassCard> : null}

    {ranked ? <>
      <Section title={t('doctorReport.differentialTitle')} hint={t('doctorReport.differentialHint')}>
        <DoctorOnlyBadge />
        {report.differential.map((item, i) => <Animated.View key={item.conditionId ?? i} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)} style={[styles.item, item.flagged && styles.danger]}
          accessible accessibilityLabel={`${t('doctorReport.rank', { n: item.rank ?? i + 1 })}. ${item.flagged ? `${t('doctorReport.danger')}. ` : ''}${item.condition}`}>
          <View style={styles.line}>
            <View style={[styles.rank, { backgroundColor: colors.accentTint }]}><AppText variant="secondary" color={colors.accentText} style={styles.bold}>{String(item.rank ?? i + 1)}</AppText></View>
            <AppText variant="bodyStrong" style={styles.grow}>{item.condition}</AppText>
            {item.flagged ? <Ionicons name="pin" size={18} color={colors.danger} accessibilityLabel={t('doctorReport.danger')} /> : null}
          </View>
          <AppText>{item.reason}</AppText>
          <View style={styles.chips}>
            {(item.matchedFacts ?? []).map((f) => <Chip key={`m${f}`} tone="involved" label={f} icon="checkmark" accessibilityLabel={`${t('doctorUi.matched')}: ${f}`} />)}
            {(item.contradictedFacts ?? []).map((f) => <Chip key={`c${f}`} tone="warn" label={f} icon="close" accessibilityLabel={`${t('doctorUi.contradicted')}: ${f}`} />)}
            {(item.unknownFacts ?? []).map((f) => <Chip key={`u${f}`} label={f} icon="help" accessibilityLabel={`${t('doctorUi.unknownFact')}: ${f}`} />)}
          </View>
          {details ? <>
            <AppText variant="secondary" color={colors.muted}>{t('doctorReport.source', { source: item.source })}</AppText>
            <AppText variant="secondary" color={colors.muted}>{item.label ?? t('doctorReport.draft')}</AppText>
            {typeof item.score === 'number' ? <AppText variant="secondary" color={colors.muted}>{t('doctorReport.score', { score: item.score })}</AppText> : null}
          </> : null}
        </Animated.View>)}
      </Section>

      <Section title={t('doctorReport.writeUpTitle')} open={false}>
        <AppText variant="secondary" color={colors.ai}>{t('doctorReport.aiLabel')}</AppText>
        <AppText variant="secondary" color={colors.muted}>{t('doctorReport.writeUpAid')}</AppText>
        {report.muscleNote ? <AppText>{report.muscleNote}</AppText> : null}
      </Section>

      {details && report.evidence && report.evidence.items.length > 0 ? (
        <Section title={t('doctorReport.evidenceTitle')} open={false}>
          <AppText variant="secondary" color={colors.muted}>{report.evidence.label}</AppText>
          {report.evidence.items.map((it) => <View key={it.conditionId} style={styles.item}>
            {it.passages.map((p) => <View key={p.chunkId}>
              <AppText variant="secondary" color={colors.muted}>{p.title}</AppText>
              <AppText>{p.quote}</AppText>
              <AppText variant="secondary" color={colors.muted}>{p.source}</AppText>
            </View>)}
          </View>)}
          {report.evidence.attribution.map((line, i) => <AppText key={i} variant="secondary" color={colors.muted}>{t('doctorReport.credit', { line })}</AppText>)}
        </Section>
      ) : null}
    </> : null}

    {extras.onOpenChat || extras.onOpenAudit ? (
      <View style={styles.actions}>
        {extras.onOpenChat ? <Button label={t('doctorUi.openChat')} icon="chatbubbles-outline" onPress={extras.onOpenChat} /> : null}
        {extras.onOpenAudit ? <Button variant="outline" label={t('doctorUi.viewAudit')} icon="document-text-outline" onPress={extras.onOpenAudit} /> : null}
      </View>
    ) : null}
    <Button variant="outline" label={t(details ? 'doctorReport.hideDetails' : 'doctorReport.showDetails')} onPress={() => setDetails((value) => !value)} />
  </View>;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  col: { gap: 14 },
  head: { gap: 4 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  fact: { flexDirection: 'row', gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line },
  factLabel: { flex: 2 },
  factValue: { flex: 3 },
  item: { gap: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  tiny: { fontSize: 11, lineHeight: 14 },
  grow: { flex: 1 },
  changes: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  danger: { borderStartWidth: 4, borderStartColor: colors.danger, paddingHorizontal: 10, borderRadius: 12 },
  actions: { gap: 10 },
});
