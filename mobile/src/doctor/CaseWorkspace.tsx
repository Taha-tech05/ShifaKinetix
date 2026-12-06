// The doctor's case workspace (presentation only, Taha's redesign, 2026-12-05): a fixed header with the patient, the care level and
// a two-segment switcher, then either the clinical review (cards, 3D body, audit) or the patient chat. Used for an escalated
// conversation (ThreadDetail) and for a case a patient sent (SentCaseDetail). It only arranges what the screens give it: nothing is
// ranked, scored, worded or decided here, and the report and audit are still requested only when the doctor asks for them.
import { Ionicons } from '@expo/vector-icons';
import { Children, useCallback, useEffect, useState } from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { readAnnotation } from '../chat/annotation';
import type { Annotation } from '../chat/annotation';
import type { Level, Verdict } from '../gate/evaluate';
import type { TKey } from '../i18n';
import type { DoctorReport } from '../reports/doctorReport';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { MIN_TAP, spacing } from '../theme';
import { Chip } from '../ui/Chip';
import { SyncBadge } from '../ui/feedback';
import type { SyncState } from '../ui/feedback';
import { CARD_STAGGER_MS, enterDown } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { muscleRows } from './assessment';
import { CareBadge } from './CareBadge';
import { careKey } from './careLevel';
import type { ChatItem } from './ChatParts';
import type { ThreadMessage } from './threadsApi';

export type WorkspaceTab = 'clinical' | 'chat';

const ROLE_LABEL: Record<ThreadMessage['role'], TKey> = { patient: 'doctorThreads.rolePatient', assistant: 'doctorThreads.roleAssistant', doctor: 'doctorThreads.roleDoctor' };

/**
 * The report of one case, fetched only when `enabled` (the doctor asked: the server records each doctor view). `retry` asks again
 * after a failure.
 */
export function useCaseReport(api: ApiClient, id: string, enabled: boolean) {
  const [state, setState] = useState<{ report?: DoctorReport; error?: boolean }>({});
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    api.doctorReport(id).then((report) => { if (active) setState({ report }); }).catch(() => { if (active) setState({ error: true }); });
    return () => { active = false; };
  }, [api, id, enabled, nonce]);
  const retry = useCallback(() => { setState((s) => ({ report: s.report })); setNonce((n) => n + 1); }, []);
  return { ...state, retry };
}

/** A message's 3D annotation: the parsed field when the client already reads it, else the message meta; null when there is none. */
export function annotationOf(m: ThreadMessage): Annotation | null {
  const x = m as ThreadMessage & { annotation?: Annotation | null; meta?: unknown };
  return x.annotation ?? readAnnotation(x.meta);
}

/** The server's messages as chat items, in the server's order. Assistant text keeps its "AI-generated" note. */
export function messageItems(messages: ThreadMessage[], t: ReturnType<typeof useT>, aiNote: string): ChatItem[] {
  return messages.map((m) => ({
    id: String(m.id), side: m.role === 'doctor' ? 'doctor' : 'other', author: t(ROLE_LABEL[m.role]), text: m.text, at: m.at,
    annotation: annotationOf(m),
    ...(m.role === 'assistant' ? { note: aiNote } : {}),
  }));
}

/** The structures the server's narrowing put first (SAFE only, as the 3D panel shows them), for the chat's context strip. */
export function topStructures(report: DoctorReport | null | undefined, max = 3): string[] {
  if (!report || report.gate.verdict !== 'SAFE') return [];
  return muscleRows(report.narrowing).slice(0, max).map((r) => r.name);
}

/** The 2-segment switcher: Clinical Review & 3D | Patient Chat. */
export function WorkspaceTabs({ tab, onTab }: { tab: WorkspaceTab; onTab: (tab: WorkspaceTab) => void }) {
  const { colors } = useTheme();
  const t = useT();
  const items: { key: WorkspaceTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'clinical', label: t('uxWorkspace.tabClinical'), icon: 'body-outline' },
    { key: 'chat', label: t('uxWorkspace.tabChat'), icon: 'chatbubbles-outline' },
  ];
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('uxWorkspace.tabsLabel')} style={[styles.segments, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {items.map((it) => {
        const selected = tab === it.key;
        return (
          <Pressable key={it.key} accessibilityRole="tab" accessibilityLabel={it.label} accessibilityState={{ selected }} onPress={() => onTab(it.key)}
            style={[styles.segment, selected && { backgroundColor: colors.accentFill }]}>
            <Ionicons name={it.icon} size={16} color={selected ? colors.onAccent : colors.muted} />
            <AppText variant="secondary" color={selected ? colors.onAccent : colors.text} style={styles.bold} numberOfLines={1}>{it.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

interface HeaderProps {
  title: string;
  subtitle?: string;
  verdict: Verdict | null;
  level: Level | null;
  sync: SyncState | null;
  onBack?: () => void;
  /** Extra fixed line under the title (the escalation reason): stays in view on both tabs. */
  extra?: React.ReactNode;
  tab: WorkspaceTab;
  onTab: (tab: WorkspaceTab) => void;
}

/** The fixed header: Back, the patient and region, the care level (always visible), sync, then the tab switcher. It does not scroll. */
export function WorkspaceHeader({ title, subtitle, verdict, level, sync, onBack, extra, tab, onTab }: HeaderProps) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View style={[styles.head, { borderBottomColor: colors.line }]}>
      <View style={styles.row}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} hitSlop={6}
            style={[styles.back, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Ionicons name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} size={22} color={colors.text} />
          </Pressable>
        ) : null}
        <View style={styles.grow}>
          <AppText variant="h3" numberOfLines={1} accessibilityRole="header">{title}</AppText>
          {subtitle ? <AppText variant="secondary" color={colors.muted} numberOfLines={1}>{subtitle}</AppText> : null}
        </View>
        <View style={styles.badges}>
          <CareBadge verdict={verdict} level={level} small />
          {sync ? <SyncBadge state={sync} /> : null}
        </View>
      </View>
      {extra}
      <WorkspaceTabs tab={tab} onTab={onTab} />
    </View>
  );
}

/**
 * Tab 2's pinned context: region, care level, top structures, and the way back to the clinical review. Only what is known is shown
 * (the header already says "Not recorded" for an unknown care level, so it is not repeated here), and the row wraps to fit the screen.
 */
export function ContextStrip({ region, verdict, level, structures, onOpenClinical }: {
  region: string | null; verdict: Verdict | null; level: Level | null; structures: string[]; onOpenClinical: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const area = region ? t(`care.area.${region}` as TKey) : null;
  const care = careKey(verdict, level) !== 'NONE';
  const tops = structures.length ? t('uxWorkspace.topStructures', { names: structures.join(', ') }) : '';
  return (
    <View accessibilityLabel={t('uxWorkspace.contextLabel')} style={[styles.strip, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {area || care || tops ? (
        <View style={styles.stripInfo}>
          {area ? <AppText variant="secondary" color={colors.text} style={styles.bold} numberOfLines={1}>{area}</AppText> : null}
          {care ? <CareBadge verdict={verdict} level={level} small /> : null}
          {tops ? <AppText variant="secondary" color={colors.muted} numberOfLines={2} style={styles.shrink}>{tops}</AppText> : null}
        </View>
      ) : null}
      <Chip label={t('uxWorkspace.view3d')} icon="body-outline" compact onPress={onOpenClinical} style={styles.stripChip} />
    </View>
  );
}

/** Tab 1: the cards, each entering in turn (still under reduced motion), and the sticky "Reply in Patient Chat" button. */
export function ClinicalScroll({ children, onReply }: { children: React.ReactNode; onReply: () => void }) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const cards = Children.toArray(children);
  return (
    <View style={styles.fill}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.cards} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {cards.map((c, i) => <Animated.View key={i} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)}>{c}</Animated.View>)}
      </ScrollView>
      <View style={styles.cta}>
        <Button label={t('uxWorkspace.replyCta')} icon="chatbubbles-outline" onPress={onReply} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, flexGrow: 1 },
  bold: { fontWeight: '700' },
  head: { gap: spacing.sm, paddingBottom: spacing.sm, borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badges: { alignItems: 'flex-end', gap: 4 },
  back: { width: MIN_TAP, height: MIN_TAP, borderRadius: MIN_TAP / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', borderWidth: 1, borderRadius: 999, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: MIN_TAP, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4, marginTop: spacing.sm },
  stripInfo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  stripChip: { maxWidth: '100%', flexShrink: 1 },
  cards: { gap: spacing.md, paddingVertical: spacing.md, paddingBottom: 24 },
  cta: { paddingTop: spacing.sm },
});
