// Cards B and C at the top of the doctor's chat (doctor only, read-only, presentation only). Card A is the expandable
// AssessmentPanel. Everything here is drawn from what the server already sends a doctor: the doctor report, the thread's
// differential and, when the doctor asks for it, the audit trail. Nothing is ranked, re-ordered, scored or worded by the phone.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { bankFor } from '../gate/evaluate';
import type { Level, Verdict } from '../gate/evaluate';
import type { TKey } from '../i18n';
import type { DifferentialItem, DoctorReport, EvidenceBlock } from '../reports/doctorReport';
import { keyFacts, ruleLine } from '../reports/reportModel';
import type { AuditTrail } from '../reports/validation';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { DoctorOnlyBadge, RetryBanner } from '../ui/feedback';
import { GlassCard } from '../ui/GlassCard';
import { AnimatedBar, CARD_STAGGER_MS, enterDown, SkeletonLines } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { prettyId } from './assessment';
import { Chip } from '../ui/Chip';
import { CareBadge } from './CareBadge';

const MAX_SHOWN = 3;
const stamp = (iso: string) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

/** A titled card that the doctor can fold. Starts open. */
function Fold({ title, children, right, testID }: { title: string; children: React.ReactNode; right?: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(true);
  return (
    <GlassCard padding={14} style={styles.card}>
      <View style={styles.head} testID={testID}>
        <AppText variant="bodyStrong" accessibilityRole="header" style={styles.grow}>{title}</AppText>
        {right}
        <Pressable accessibilityRole="button" accessibilityLabel={`${t(open ? 'doctorUi.collapse' : 'doctorUi.expand')}: ${title}`} accessibilityState={{ expanded: open }}
          onPress={() => setOpen((o) => !o)} hitSlop={8} style={styles.fold}>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
        </Pressable>
      </View>
      {open ? children : null}
    </GlassCard>
  );
}

/** One label/value cell of the two-column facts grid. */
function Cell({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.cell, { backgroundColor: colors.surface, borderColor: colors.line }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="secondary" color={colors.muted} numberOfLines={2}>{label}</AppText>
      <AppText variant="secondary" color={muted ? colors.muted : colors.text} style={styles.bold}>{value}</AppText>
    </View>
  );
}

interface Step { key: string; at: string; title: string; lines: string[]; meta?: string; change?: string; tone: 'gate' | 'answer'; verdict?: string }

/** The answers and gate runs of the audit trail, oldest first, as one timeline. Only reads what the server recorded. */
function timeline(a: AuditTrail, t: ReturnType<typeof useT>): Step[] {
  const bank = bankFor(a.region);
  const verdictLabel = (v: string) => t(v === 'RED_FLAG' ? 'serverUi.chipUrgent' : v === 'CLARIFY' ? 'serverUi.chipNotSure' : 'serverUi.chipSafe');
  const answerText = (answer: Record<string, unknown>) => {
    if (answer.state === 'unknown' || answer.value === null || answer.value === undefined) return t('doctorAudit.notSure');
    if (answer.value === true) return t('doctorAudit.yes');
    if (answer.value === false) return t('doctorAudit.no');
    return typeof answer.value === 'string' || typeof answer.value === 'number' ? String(answer.value) : t('doctorAudit.recorded');
  };
  const steps: Step[] = [];
  let last: string | null = null;
  for (const r of a.gateRuns) {
    const change = last !== null && last !== r.verdict ? t('uxDoctor.verdictChange', { from: verdictLabel(last), to: verdictLabel(r.verdict) }) : undefined;
    last = r.verdict;
    steps.push({
      key: `g${r.id}`, at: r.ts, tone: 'gate', verdict: r.verdict, change,
      title: t('uxDoctor.gateRun', { verdict: verdictLabel(r.verdict) }),
      lines: r.firedRules.length ? r.firedRules.map((f) => (f.ruleId === 'INPUT_INVALID' ? t('doctorUi.ruleInvalid') : f.reason)) : [t('doctorReport.noRules')],
      meta: t('serverUi.ruleVersion', { version: r.ruleVersion }),
    });
  }
  for (const e of a.answerHistory) {
    steps.push({ key: `a${e.seq}`, at: e.receivedAt, tone: 'answer', title: bank?.questions.find((q) => q.questionId === e.questionId)?.wording ?? t('doctorAudit.additionalAnswer'), lines: [answerText(e.answer)] });
  }
  // stable: equal times keep the server's order
  return steps.map((s, i) => ({ s, i })).sort((x, y) => (x.s.at < y.s.at ? -1 : x.s.at > y.s.at ? 1 : x.i - y.i)).map((x) => x.s);
}

/** The vertical stepper of the full Q&A and audit log. Requested only when the doctor opens it (the server records the view). */
function AuditTimeline({ api, id }: { api: ApiClient; id: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [state, setState] = useState<{ audit?: AuditTrail; failed?: boolean }>({});
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let active = true;
    api.audit(id).then((audit) => { if (active) setState({ audit }); }).catch(() => { if (active) setState({ failed: true }); });
    return () => { active = false; };
  }, [api, id, nonce]);
  const steps = useMemo(() => (state.audit ? timeline(state.audit, t) : []), [state.audit, t]);
  if (state.failed) return <RetryBanner message={t('serverUi.auditError')} onRetry={() => { setState({}); setNonce((n) => n + 1); }} />;
  if (!state.audit) {
    return <View style={styles.gap}><SkeletonLines label={t('ux.auditSyncing')} /><AppText variant="secondary" color={colors.muted} accessibilityRole="alert">{t('ux.auditSyncing')}</AppText></View>;
  }
  if (steps.length === 0) return <AppText variant="secondary" color={colors.muted}>{t('doctorUi.auditNothing')}</AppText>;
  return (
    <View accessibilityLabel={t('uxDoctor.timelineTitle')}>
      {steps.map((s, i) => {
        const dot = s.tone === 'gate' ? (s.verdict === 'RED_FLAG' ? colors.danger : s.verdict === 'CLARIFY' ? colors.cautionBase : colors.safeBase) : colors.accent;
        return (
          <View key={s.key} style={styles.step}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: dot, borderColor: colors.cardFill }]} />
              {i < steps.length - 1 ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
            </View>
            <View style={styles.stepBody} accessible>
              <AppText variant="secondary" color={colors.muted}>{stamp(s.at)}</AppText>
              <AppText variant="secondary" color={colors.text} style={styles.bold}>{s.title}</AppText>
              {s.change ? <AppText variant="secondary" color={colors.text}>{s.change}</AppText> : null}
              {s.lines.map((l, j) => <AppText key={j} variant="secondary" color={colors.text}>{l}</AppText>)}
              {s.meta ? <AppText variant="secondary" color={colors.muted}>{s.meta}</AppText> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Card B: the care level and the rules the gate fired, the patient's own facts in two columns, and on request the full Q&A and
 * audit timeline.
 */
export function FactsCard({ report, api, id, verdict, level, showRules = true, showAudit = true }: {
  report: DoctorReport; api: ApiClient; id: string; verdict: Verdict | null; level: Level | null;
  /** The case workspace shows the fired rules in its hero card and the audit in its own card, so it turns these two off. */
  showRules?: boolean; showAudit?: boolean;
}) {
  const { colors } = useTheme();
  const t = useT();
  const [audit, setAudit] = useState(false);
  const rules = report.gate.firedRules.map((r) => ruleLine(r, t));
  const facts = keyFacts(report.facts, t);
  const area = report.region ? t(`care.area.${report.region}` as TKey) : t('doctorUi.notRecorded');
  const sub = report.selection?.subRegionId ? ` · ${prettyId(report.selection.subRegionId)}` : '';
  return (
    <Fold title={t('uxDoctor.factsTitle')} testID="card-facts" right={<CareBadge verdict={verdict ?? report.gate.verdict} level={level} small />}>
      {showRules ? <View style={styles.gap}>
        <AppText variant="secondary" color={colors.muted} style={styles.bold}>{t('ux.firedRules')}</AppText>
        {rules.length === 0 ? <AppText variant="secondary" color={colors.text}>{t('ux.noRules')}</AppText> : null}
        {rules.map((r) => (
          <View key={r.id} style={styles.ruleRow}>
            <Ionicons name="alert-circle-outline" size={16} color={report.gate.verdict === 'RED_FLAG' ? colors.danger : colors.cautionBase} />
            <AppText variant="secondary" color={colors.text} style={styles.grow}>{r.reason}</AppText>
          </View>
        ))}
      </View> : null}
      <View style={styles.gap}>
        <AppText variant="secondary" color={colors.muted} style={styles.bold}>{t('ux.patientFacts')}</AppText>
        <View style={styles.grid}>
          <Cell label={t('ux.tappedRegion')} value={`${area}${sub}`} />
          {facts.map((f) => <Cell key={f.id} label={f.label} value={f.value} muted={!f.recorded} />)}
        </View>
      </View>
      {showAudit ? <>
        <Pressable accessibilityRole="button" accessibilityLabel={t(audit ? 'ux.hideAudit' : 'ux.viewAudit')} accessibilityState={{ expanded: audit }}
          onPress={() => setAudit((a) => !a)} style={[styles.auditToggle, { borderColor: colors.line }]}>
          <Ionicons name="git-commit-outline" size={18} color={colors.accentText} />
          <AppText variant="secondary" color={colors.accentText} style={[styles.bold, styles.grow]}>{t(audit ? 'ux.hideAudit' : 'ux.viewAudit')}</AppText>
          <Ionicons name={audit ? 'chevron-up' : 'chevron-down'} size={18} color={colors.accentText} />
        </Pressable>
        {audit ? <AuditTimeline api={api} id={id} /> : null}
      </> : null}
    </Fold>
  );
}

/**
 * Card 1 of the case workspace: the care level the gate returned and the rules it fired. Before the doctor opens the assessment
 * (a recorded view), it shows only what the case list already had and the button that loads the report.
 */
export function HeroCard({ verdict, level, report, loading, onLoad, onOpenReport }: {
  verdict: Verdict | null; level: Level | null; report: DoctorReport | null; loading: boolean;
  onLoad: () => void; onOpenReport: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const rules = report ? report.gate.firedRules.map((r) => ruleLine(r, t)) : [];
  return (
    <GlassCard padding={14} style={styles.card}>
      <View style={styles.head} testID="card-hero">
        <AppText variant="bodyStrong" accessibilityRole="header" style={styles.grow}>{t('uxWorkspace.heroTitle')}</AppText>
        <CareBadge verdict={verdict ?? report?.gate.verdict ?? null} level={level ?? report?.gate.level ?? null} />
      </View>
      {report ? (
        <View style={styles.gap}>
          <View style={styles.wrap}>
            <View style={[styles.badge, { backgroundColor: colors.neutral, borderColor: colors.line }]}>
              <Ionicons name="shield-checkmark-outline" size={12} color={colors.muted} />
              <AppText variant="secondary" color={colors.muted} style={styles.small}>{t('uxWorkspace.firedCount', { n: rules.length })}</AppText>
            </View>
          </View>
          {rules.length === 0 ? <AppText variant="secondary" color={colors.text}>{t('ux.noRules')}</AppText> : null}
          {rules.map((r) => (
            <View key={r.id} style={styles.ruleRow}>
              <Ionicons name="alert-circle-outline" size={16} color={report.gate.verdict === 'RED_FLAG' ? colors.danger : colors.cautionBase} />
              <AppText variant="secondary" color={colors.text} style={styles.grow}>{r.reason}</AppText>
            </View>
          ))}
        </View>
      ) : loading ? (
        <View style={styles.gap}>
          <SkeletonLines label={t('ux.reportSyncing')} />
          <AppText variant="secondary" color={colors.muted}>{t('ux.reportSyncing')}</AppText>
        </View>
      ) : (
        <View style={styles.gap}>
          <AppText variant="secondary" color={colors.muted}>{t('uxWorkspace.heroNotLoaded')}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t('uxDoctor.loadCardsNote')}</AppText>
          <View style={styles.wrap}>
            <Chip label={t('uxDoctor.loadCards')} icon="albums-outline" emphasis="primary" onPress={onLoad} />
          </View>
        </View>
      )}
      <View style={styles.wrap}>
        <Chip label={t('ux.fullReport')} icon="document-text-outline" compact onPress={onOpenReport} />
      </View>
    </GlassCard>
  );
}

/**
 * Card 5 of the case workspace: the full Q&A and audit timeline in a folded card. Nothing is requested until the doctor opens it
 * (the server records each audit view); once opened it stays loaded while the card is folded again.
 */
export function AuditCard({ api, id }: { api: ApiClient; id: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  return (
    <GlassCard padding={14} style={styles.card}>
      <Pressable testID="card-audit" accessibilityRole="button" accessibilityLabel={t(open ? 'ux.hideAudit' : 'ux.viewAudit')} accessibilityState={{ expanded: open }}
        onPress={() => { setOpen((o) => !o); setSeen(true); }} style={styles.auditHead}>
        <Ionicons name="git-commit-outline" size={18} color={colors.accentText} />
        <AppText variant="bodyStrong" accessibilityRole="header" style={styles.grow}>{t('uxDoctor.timelineTitle')}</AppText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
      </Pressable>
      {!seen ? <AppText variant="secondary" color={colors.muted}>{t('uxWorkspace.auditNote')}</AppText> : null}
      {seen ? <View style={open ? null : styles.hidden}><AuditTimeline api={api} id={id} /></View> : null}
    </GlassCard>
  );
}

/** Bar values from the server's own scores: a 0..1 score as it is; other scales relative to the top shown score. No score, no bar. */
function barValues(items: DifferentialItem[]): { values: (number | null)[]; relative: boolean } {
  const scores = items.map((d) => (typeof d.score === 'number' && Number.isFinite(d.score) && d.score >= 0 ? d.score : null));
  const present = scores.filter((s): s is number => s !== null);
  if (present.length === 0) return { values: scores, relative: false };
  if (present.every((s) => s <= 1)) return { values: scores, relative: false };
  const max = Math.max(...present);
  return { values: scores.map((s) => (s === null || max <= 0 ? null : s / max)), relative: true };
}

function SourceBadge({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.neutral, borderColor: colors.line }]}>
      <Ionicons name="book-outline" size={12} color={colors.muted} />
      <AppText variant="secondary" color={colors.muted} numberOfLines={1} style={styles.small}>{text}</AppText>
    </View>
  );
}

function FactChip({ text, kind }: { text: string; kind: 'matched' | 'contradicted' }) {
  const { colors } = useTheme();
  const look = kind === 'matched' ? { bg: colors.safeTint, border: colors.safeBorder, fg: colors.safe, icon: 'checkmark' as const } : { bg: colors.dangerTint, border: colors.dangerBorder, fg: colors.dangerDark, icon: 'close' as const };
  return (
    <View style={[styles.badge, { backgroundColor: look.bg, borderColor: look.border }]}>
      <Ionicons name={look.icon} size={12} color={look.fg} />
      <AppText variant="secondary" color={look.fg} style={styles.small}>{text}</AppText>
    </View>
  );
}

function Candidate({ item, index, value, evidence }: { item: DifferentialItem; index: number; value: number | null; evidence?: EvidenceBlock | null }) {
  const { colors } = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const matched = item.matchedFacts ?? [];
  const contradicted = item.contradictedFacts ?? [];
  const passages = evidence?.items.find((e) => item.conditionId && e.conditionId === item.conditionId)?.passages ?? [];
  const sources = [...new Set([item.source, ...passages.map((p) => p.source)].map((s) => s.trim()).filter(Boolean))];
  const rank = item.rank ?? index + 1;
  return (
    <Animated.View entering={enterDown(reduceMotion, index, CARD_STAGGER_MS)} style={[styles.cand, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      <View style={styles.head}>
        <View style={[styles.rank, { backgroundColor: index === 0 ? colors.accentFill : colors.accentTint }]}>
          <AppText variant="secondary" color={index === 0 ? colors.onAccent : colors.accentText} style={styles.bold}>{String(rank)}</AppText>
        </View>
        <AppText variant="bodyStrong" style={styles.grow}>{item.condition}</AppText>
      </View>
      {value !== null ? (
        <View style={styles.gap} accessible accessibilityLabel={`${t('ux.evidenceStrength')}: ${Math.round(value * 100)}%`}>
          <AppText variant="secondary" color={colors.muted}>{t('ux.evidenceStrength')}</AppText>
          <AnimatedBar value={value} delay={index * CARD_STAGGER_MS} color={colors.accent} />
        </View>
      ) : null}
      <AppText variant="secondary" color={colors.text}>{item.reason}</AppText>
      {sources.length ? <View style={styles.wrap} accessibilityLabel={t('uxDoctor.sources')}>{sources.map((s) => <SourceBadge key={s} text={s} />)}</View> : null}
      {matched.length || contradicted.length ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t(open ? 'ux.hideEvidence' : 'ux.showEvidence')}: ${item.condition}`} accessibilityState={{ expanded: open }}
            onPress={() => setOpen((o) => !o)} style={styles.evToggle} hitSlop={6}>
            <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{t(open ? 'ux.hideEvidence' : 'ux.showEvidence')}</AppText>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accentText} />
          </Pressable>
          {open ? (
            <View style={styles.gap}>
              {matched.length ? <><AppText variant="secondary" color={colors.muted}>{t('ux.matched')}</AppText><View style={styles.wrap}>{matched.map((m) => <FactChip key={`m${m}`} text={m} kind="matched" />)}</View></> : null}
              {contradicted.length ? <><AppText variant="secondary" color={colors.muted}>{t('ux.contradicted')}</AppText><View style={styles.wrap}>{contradicted.map((m) => <FactChip key={`c${m}`} text={m} kind="contradicted" />)}</View></> : null}
            </View>
          ) : null}
        </>
      ) : null}
    </Animated.View>
  );
}

/**
 * Card C: the server's ranked draft differential, doctor only, in the server's order (never re-ranked here), at most three shown.
 * The bar is drawn only from a score the server sent; without one there is no bar.
 */
export function DifferentialCard({ items, evidence }: { items: DifferentialItem[]; evidence?: EvidenceBlock | null }) {
  const { colors } = useTheme();
  const t = useT();
  const shown = items.slice(0, MAX_SHOWN);
  const { values, relative } = barValues(shown);
  return (
    <Fold title={t('uxDoctor.diffTitle')} testID="card-differential">
      <DoctorOnlyBadge />
      <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.differentialTitle')}</AppText>
      <AppText variant="secondary" color={colors.caution}>{t('regionReview.notice')}</AppText>
      {shown.map((d, i) => <Candidate key={`${d.conditionId ?? d.condition}-${i}`} item={d} index={i} value={values[i] ?? null} evidence={evidence} />)}
      {items.length > shown.length ? <AppText variant="secondary" color={colors.muted}>{t('uxDoctor.shownOf', { n: shown.length, total: items.length })}</AppText> : null}
      {relative ? <AppText variant="secondary" color={colors.muted}>{t('uxDoctor.scoreRelative')}</AppText> : null}
    </Fold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  bold: { fontWeight: '700' },
  small: { fontSize: 12, lineHeight: 16 },
  gap: { gap: 6 },
  fold: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  auditHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  hidden: { display: 'none' },
  auditToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderTopWidth: 1, paddingTop: 8 },
  step: { flexDirection: 'row', gap: 10 },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 4 },
  line: { flex: 1, width: 2, marginVertical: 2 },
  stepBody: { flex: 1, gap: 2, paddingBottom: 12 },
  cand: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, maxWidth: '100%' },
  evToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, alignSelf: 'flex-start' },
});
