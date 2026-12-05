import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { AccessibilityInfo, FlatList, I18nManager, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { BodyViewer } from '../components/BodyViewer';
import { MovementStage } from '../components/movement/MovementStage';
import type { MovementStageHandle } from '../components/movement/MovementStage';
import { SosButton } from '../components/SosButton';
import { chatUiEnabled } from '../chat/config';
import { chatLog } from '../chat/devLog';
import { EarlierHandle } from '../chat/live/EarlierHandle';
import { BOTTOM_ANCHOR, composerAllowed, composerBottomOffset, isCompact, isImmediate, selectRows } from '../chat/live/helpers';
import { LiveComposer } from '../chat/live/LiveComposer';
import { WriteInRow } from '../chat/live/WriteInRow';
import { supersedeExcept, useWriteIn } from '../chat/live/writeInFlow';
import { useTypedCheck } from '../chat/live/useTypedCheck';
import type { WriteInEntry } from '../chat/live/writeInFlow';
import { SeeBodyPill } from '../chat/live/SeeBodyPill';
import { useKeyboardHeight } from '../chat/live/useKeyboardHeight';
import { highlightNamesFor } from '../regions/regionMap';
import { outOfScopeMessage } from '../regions/messages';
import { RegionReviewNotice } from '../regions/RegionReviewNotice';
import { regionLabel, selectionKey } from '../regions/labels';
import type { BodyLayer } from '../regions/types';
import { useChrome } from '../store/chrome';
import { useSession } from '../store/session';
import { useT } from '../store/settings';
import { Callout } from './Callout';
import { LegStage } from '../components/movement/LegStage';
import { LeaderLabels } from '../components/narrowing/LeaderLabels';
import { LEG_MOVEMENTS } from '../movement/legPose';
import type { StageProps } from './scene';
import { TraceBody } from '../trace/TraceBody';
import { PairView, useChatPairs } from './ChatHistory';
import type { Pair } from './ChatHistory';
import { BotBubble, TypingDots, UserBubble, useTypingDelay } from './chat';
import { Chip } from './Chip';
import { FloatingControl } from './FloatingControl';
import { GlassCard } from './GlassCard';
import { COVER_MS, GlassSheet, OPEN_MS } from './GlassSheet';
import { OfflineBanner } from './feedback';
import { PulseOrb, enterDown } from './motion';
import { GradientBackground } from './GradientBackground';
import type { GlassSheetHandle, SnapName } from './GlassSheet';
import { LanguageMenu } from './LanguageMenu';
import { Legend } from './Legend';
import { useScene } from './scene';
import { useTheme, useThemePref } from './ThemeProvider';
import { font } from './theme';

/** Routes that accept taps on the body. */
const TAPPABLE = new Set(['body', 'confirm']);
/** Routes that show the 3D body: the area tap, the narrowing and movement steps, the result. Not the intro or the male/female choice: the body is drawn once the model is chosen. */
const BODY_ROUTES = new Set(['fork', 'body', 'confirm', 'trace', 'movement', 'result']);
/** The routes that ask the fixed safety questions. */
const SAFETY_ROUTES = new Set(['danger', 'reask']);
/** Routes that use the movement stage (the rigged body with highlights); the others use the picking body. */
const MOVEMENT_STAGE_ROUTES = new Set(['movement', 'result']);
/** Height of the one row of floating controls at the top (back, Muscle/Bone, SOS). The expanded sheet stops just below it. */
const TOP_ROW = 56;
/** The body is drawn this long after the sheet starts to shrink from full screen, so the sheet animation is not interrupted by the 3D mount. */
const BODY_MOUNT_DELAY_MS = OPEN_MS - 120;
/** On the final report the body is shown this long, then the sheet grows over it. */
export const COVER_HOLD_MS = 1200;

/** The phone's "reduce motion" setting, kept up to date. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
    const sub = (AccessibilityInfo as unknown as { addEventListener?: (n: string, f: (v: boolean) => void) => { remove: () => void } }).addEventListener?.('reduceMotionChanged', setReduce);
    return () => sub?.remove();
  }, []);
  return reduce;
}

type Row = { key: string; pair: Pair } | { key: string; free: { text: string } } | { key: string; wi: WriteInEntry } | { key: 'demo' } | { key: 'current' } | { key: 'typing' };

/**
 * The one persistent chat list. Answered questions come from the saved answers (read-only), the question being asked is the last row,
 * and a new question is APPENDED (after the typing dots): nothing above it is rebuilt. Near the bottom the list follows the new
 * question; if the patient has scrolled up it stays exactly where it is and a small "Current question" pill offers the way down.
 */
function ChatList({ afterConfirm, safetyStep, reduceMotion, bottomPad, onScrollUser, onCurrentHeight, chatUi, compact }: { afterConfirm: boolean; safetyStep: boolean; reduceMotion: boolean; bottomPad: number; onScrollUser: () => void; onCurrentHeight: (h: number) => void; chatUi: boolean; compact: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const sheet = useScene((s) => s.sheet);
  const [last, setLast] = useState<typeof sheet>(null);
  const mode = useScene((s) => s.mode);
  // new chat UI: escalation and verdict screens (red flag, unclear) appear at once, without the typing dots
  const immediate = chatUi && isImmediate(mode);
  // new chat: no dots row and no waiting on the old question here; each question shows its own dots, in its own bubble (QuestionBlock)
  const typing = useTypingDelay(sheet?.contentKey ?? '', reduceMotion) && !immediate && !chatUi;
  if (sheet && !typing && last !== sheet) setLast(sheet);
  // while the dots show, the previous message stays where it was. The same when the screen is briefly gone: after every answer the safety
  // guard unmounts it for a moment while it re-checks the saved answers, and the chat must not blink or jump.
  const shown = typing ? last : (sheet ?? last);
  const live = sheet !== null && !typing;
  const pairs = useChatPairs((typing ? last : (sheet ?? last))?.ownIds ?? [], afterConfirm);
  const demoDismissed = useScene((st) => st.demoDismissed);
  const freeTexts = useScene((st) => st.freeTexts);
  const writeIns = useWriteIn((st) => st.entries);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const allRows = useMemo<Row[]>(
    () => [
      ...(demoDismissed ? [] : [{ key: 'demo' as const }]),
      ...pairs.map((p) => ({ key: `p-${p.key}`, pair: p })),
      ...(chatUi ? freeTexts.map((f) => ({ key: `free-${f.id}`, free: { text: f.text } })) : []),
      ...(chatUi ? writeIns.map((w) => ({ key: `wi-${w.id}`, wi: w })) : []),
      { key: 'current' as const },
      ...(typing ? [{ key: 'typing' as const }] : []),
    ],
    [pairs, typing, demoDismissed, chatUi, freeTexts, writeIns],
  );
  // compact: only the current question and its options, with the earlier answers behind a handle
  const rows = useMemo(() => (chatUi ? selectRows(allRows, compact, earlierOpen) : allRows), [allRows, chatUi, compact, earlierOpen]);


  // Change on an earlier safety answer (DEC-7 step 2): only while the safety questions are being asked, never on the urgent or
  // unclear screens. It opens the safety screen's own review of that question: the same fixed question, no Skip, the same save, and
  // the gate runs again.
  const changeFor = (pair: Pair) => {
    const id = pair.safetyId;
    if (!safetyStep || mode !== 'questions' || !id) return undefined;
    // replace, not push: a second safety screen on top would leave the old one underneath, showing an out-of-date question
    return () => router.replace({ pathname: '/report/danger', params: { review: id } } as never);
  };

  const list = useRef<FlatList<Row>>(null);
  const viewH = useRef(0);
  const offsetY = useRef(0);
  const contentH = useRef(0);
  const currentH = useRef(0);
  const prevKey = useRef('');
  const sameRoute = useRef(false);
  const lastDragAt = useRef(0);
  const [pill, setPill] = useState(false);
  const currentIndex = rows.findIndex((r) => r.key === 'current');
  // The native scrollToEnd stops short of the bottom padding, which leaves the options against the phone's gesture bar. Scroll to the real
  // end (content height includes the padding) instead, and once more after the rows have settled.
  const toEnd = useCallback(() => {
    const go = (animated: boolean) => list.current?.scrollToOffset({ offset: Math.max(0, contentH.current - viewH.current), animated });
    go(!reduceMotion);
    setTimeout(() => go(false), 350);
  }, [reduceMotion]);
  /** Bring the top of the current question into view (a tall question is read from its start). */
  const toCurrent = useCallback(() => {
    if (currentIndex < 0) return toEnd();
    list.current?.scrollToIndex({ index: currentIndex, viewPosition: 0, animated: !reduceMotion });
  }, [currentIndex, reduceMotion, toEnd]);
  // "at the current question": the end of the list, or anywhere inside the current question (a tall one is read by scrolling inside it, and
  // answering from the middle of it must still bring the next question into view)
  const nearEnd = () => {
    const bottom = offsetY.current + viewH.current;
    const currentTop = contentH.current - bottomPad - currentH.current;
    return bottom >= contentH.current - 120 || bottom >= currentTop + 48;
  };
  /**
   * Show the newest question and its options. The list follows unless the patient scrolled it by hand a moment ago and is not at the end:
   * then it stays exactly where it is and the "Current question" pill offers the way down.
   */
  const follow = useCallback(() => {
    const away = Date.now() - lastDragAt.current < 6000 && !nearEnd();
    if (away) {
      setPill(true);
      return;
    }
    setPill(false);
    // a question added inside the same screen (the basics) is at the end of the block; a short one fits, a new tall screen is read from its start
    if (chatUi || currentH.current <= viewH.current - 8 || sameRoute.current) toEnd(); // new chat: always the options, never only the top of a tall question
    else toCurrent();
  }, [toCurrent, toEnd, chatUi]);
  // the content and the sheet change size in steps (a new question, the sheet settling on its fit height): follow once, after the last change
  const followRef = useRef(follow);
  followRef.current = follow; // eslint-disable-line react-hooks/refs
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleFollow = useCallback(() => {
    if (followTimer.current) clearTimeout(followTimer.current);
    followTimer.current = setTimeout(() => followRef.current(), 90);
  }, []);
  useEffect(
    () => () => {
      if (followTimer.current) clearTimeout(followTimer.current);
    },
    [],
  );
  const key = sheet?.contentKey ?? '';
  useEffect(() => {
    sameRoute.current = prevKey.current.split('-')[0] === key.split('-')[0];
    prevKey.current = key;
    scheduleFollow();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const onSize = (_w: number, h: number) => {
    contentH.current = h;
    scheduleFollow();
  };

  return (
    <View style={styles.fill}>
      <FlatList
        ref={list}
        data={rows}
        // the last row is drawn from what the route handed over, not from the list data: redraw it when that changes
        extraData={shown}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) =>
          'pair' in item ? (
            <PairView pair={item.pair} onChange={changeFor(item.pair)} />
          ) : 'wi' in item ? (
            <WriteInRow entry={item.wi} />
          ) : 'free' in item ? (
            <View style={styles.current}>
              <UserBubble text={item.free.text} />
              <BotBubble tone="caution">{t('chat.demoFreeText')}</BotBubble>
            </View>
          ) : item.key === 'demo' ? (
            <BotBubble tone="caution">
              <Text style={[font.body, { color: colors.text, fontWeight: '700' }]} accessibilityRole="alert">
                {t('demoBanner')}
              </Text>
              <Chip large selected label={t('scene.dismiss')} onPress={() => useScene.getState().dismissDemo()} />
            </BotBubble>
          ) : item.key === 'typing' ? (
            <TypingDots label={t('scene.typing')} still={reduceMotion} />
          ) : (
            <Animated.View
              // each new question springs in from below, like a chat message arriving
              key={shown?.contentKey}
              entering={enterDown(reduceMotion)}
              pointerEvents={live ? 'auto' : 'none'}
              style={styles.current}
              onLayout={(e: LayoutChangeEvent) => {
                currentH.current = e.nativeEvent.layout.height;
                onCurrentHeight(e.nativeEvent.layout.height);
              }}
            >
              {shown?.node}
            </Animated.View>
          )
        }
        ItemSeparatorComponent={Gap}
        contentContainerStyle={[styles.listContent, { paddingBottom: bottomPad }, chatUi && styles.bottomAnchor]}
        ListHeaderComponent={chatUi && compact ? <EarlierHandle count={pairs.length} open={earlierOpen} onToggle={() => setEarlierOpen((o) => !o)} /> : undefined}
        keyboardShouldPersistTaps="handled"
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        onLayout={(e: LayoutChangeEvent) => {
          // the sheet changed height: the question and its options are brought into view again
          viewH.current = e.nativeEvent.layout.height;
          scheduleFollow();
        }}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          offsetY.current = e.nativeEvent.contentOffset.y;
          if (nearEnd()) setPill(false);
        }}
        scrollEventThrottle={100}
        onScrollToIndexFailed={() => toEnd()}
        onContentSizeChange={onSize}
        onScrollBeginDrag={() => {
          lastDragAt.current = Date.now();
          onScrollUser();
        }}
        onScrollEndDrag={() => {
          lastDragAt.current = Date.now();
        }}
        showsVerticalScrollIndicator={false}
      />
      {pill ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('scene.currentQuestion')}
          onPress={() => {
            lastDragAt.current = 0;
            setPill(false);
            toCurrent();
          }}
          style={[styles.pill, { backgroundColor: colors.accentFill, shadowColor: colors.shadow }]}
        >
          <Text style={[font.caption, { color: colors.onAccent, fontWeight: '800' }]}>{t('scene.currentQuestion')}</Text>
          <Ionicons name="arrow-down" size={16} color={colors.onAccent} />
        </Pressable>
      ) : null}
    </View>
  );
}

function StaticMovementStage({ still, side, layer, frameInset, reduceMotion, onStatus, onPlayedOnce }: {
  still: NonNullable<StageProps['still']>; side: 'right' | 'left'; layer: BodyLayer; frameInset: number; reduceMotion: boolean;
  onStatus: (s: 'loading' | 'ready' | 'plain') => void; onPlayedOnce: () => void;
}) {
  const t = useT();
  const [width, setWidth] = useState(0);
  const [points, setPoints] = useState<{ id: string; x: number; y: number }[]>([]);
  const labels = still.labels ?? [];
  const levelText = { higher: t('scene.levelHigh'), moderate: t('scene.levelMedium'), low: t('scene.levelLow') } as const;
  const named = points.flatMap((p) => {
    const l = labels.find((x) => x.id === p.id);
    return l ? [{ ...p, name: l.level ? `${l.name}: ${levelText[l.level]}` : l.name }] : [];
  });
  const body = (
    <BodyViewer
      bare
      readOnly
      layer={still.layer ?? layer}
      frameInset={frameInset}
      highlightedIds={[]}
      onSelect={() => undefined}
      focus={still.focus}
      tintNames={still.tintNames}
      tintLevels={still.tintLevels}
      focusTint={still.focusTint}
      labels={labels.length > 0 ? labels : undefined}
      onLabels={labels.length > 0 ? setPoints : undefined}
      onStatus={onStatus}
    />
  );
  // the possible muscles named next to the body, like the shoulder's stage (Taha's decision, 2026-12-05)
  const picture = labels.length === 0 ? body : (
    <View style={styles.fill} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {body}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <LeaderLabels width={width} anchors={named} />
      </View>
    </View>
  );
  if (!LEG_MOVEMENTS[still.id]) return picture;
  return <LegStage key={still.id} movementId={still.id} side={side} layer={layer} tintNames={still.tintNames} frameInset={frameInset} onPlayedOnce={onPlayedOnce}
    reduceMotion={reduceMotion} fallback={picture} />;
}

/** The progress line grows to its new length instead of jumping. */
function ProgressFill({ value, color }: { value: number; color: string }) {
  const w = useSharedValue(value);
  useEffect(() => {
    w.value = withTiming(value, { duration: 450 });
  }, [value, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return <Animated.View style={[styles.lineFill, { backgroundColor: color }, style]} />;
}

const Gap = () => <View style={styles.gap} />;

/** New chat UI only: a full-size box the sheet is anchored to, lifted above the keyboard on iOS. Without the flag the sheet is exactly where it was. */
function SheetLayer({ enabled, lift, children }: { enabled: boolean; lift: number; children: React.ReactNode }) {
  if (!enabled) return <>{children}</>;
  return (
    <View style={[styles.sheetLayer, { bottom: lift }]} pointerEvents="box-none">
      {children}
    </View>
  );
}

/**
 * The persistent layers of the symptom flow, mounted once by report/_layout: the 3D body (full screen, original studio background,
 * no box), floating controls, the tap callout and the one chat sheet. Where the 3D body is not shown (the red-flag questions and the
 * red-flag state) the chat takes the whole screen and the 3D canvas is not mounted at all.
 */
export function SceneHost({ leaf }: { leaf: string }) {
  const { colors, scheme } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  // the body is framed below the controls at the top (the top row and, when there is a region, its chip)
  const [topH, setTopH] = useState(TOP_ROW + insets.top + 8);
  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const bodyVisible = BODY_ROUTES.has(leaf);
  const movementStage = MOVEMENT_STAGE_ROUTES.has(leaf);
  const selection = useSession((s) => s.selection);
  const mode = useSession((s) => s.mode);
  const setSelection = useSession((s) => s.setSelection);
  const scene = useScene(useShallow((s) => ({ onBack: s.onBack, progress: s.progress, mode: s.mode, stepKey: s.stepKey, instruction: s.instruction, stage: s.stage, demoDismissed: s.demoDismissed })));
  const [layer, setLayer] = useState<BodyLayer>('muscle');
  const [snap, setSnap] = useState<SnapName>('compressed');
  // the sheet's real height in px (the body is framed above it) and the height of the current question with its options (for the fit height)
  const [sheetH, setSheetH] = useState(0);
  const [fitContent, setFitContent] = useState(0);
  // the height of the message box under the list (new chat): the sheet's fit height must have room for it, or the options are pushed out of view
  const [boxH, setBoxH] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'plain'>('loading');
  const [message, setMessage] = useState<'none' | 'miss' | 'outOfScope'>('none');
  const [legend, setLegend] = useState(false);
  const sheetRef = useRef<GlassSheetHandle>(null);
  const setPref = useThemePref((s) => s.setPref);
  const stageRef = useRef<MovementStageHandle>(null);

  // the "tap the area" note goes away by itself
  useEffect(() => {
    if (message === 'none') return;
    const id = setTimeout(() => setMessage('none'), 3500);
    return () => clearTimeout(id);
  }, [message]);

  // the question screens draw no app-wide demo strip: this screen has its own dismissible banner
  useEffect(() => {
    useChrome.getState().setCompact(true);
    return () => useChrome.getState().setCompact(false);
  }, []);

  // ---- tap callout: screen position of the tapped point, written to shared values (no React render per frame) ----
  const px = useSharedValue(0);
  const py = useSharedValue(0);
  const facing = useSharedValue(0);
  const onProject = useCallback(
    (p: { x: number; y: number; facing: number } | null) => {
      /* eslint-disable react-hooks/immutability -- shared values are written from the 3D frame loop on purpose: no React render per frame */
      if (!p) {
        facing.value = 0;
        return;
      }
      px.value = p.x;
      py.value = p.y;
      facing.value = p.facing;
      /* eslint-enable react-hooks/immutability */
    },
    [px, py, facing],
  );
  const label = selection ? regionLabel(selection.regionId, selection.subRegionId) : null;
  const highlightNames = useMemo(() => (mode ? highlightNamesFor(selection, mode) : []), [mode, selection]);

  // ---- sheet automation: manual control always wins for the current step ----
  // while the sheet shrinks from full screen, the list re-measures and reports new fit heights: they must not restart the animation
  const openingUntil = useRef(0);
  const wasBody = useRef(bodyVisible);
  const userOverride = useRef(false);
  const dragging = useRef(false);
  const played = useRef(false);
  const mark = useCallback(() => {
    userOverride.current = true;
    dragging.current = true;
  }, []);
  const move = useCallback((s: Exclude<SnapName, 'free'>) => {
    if (userOverride.current || dragging.current) return;
    sheetRef.current?.snapTo(s);
  }, []);
  // the final report (with the choice of the AI chat or a doctor) grows over the body; the patient can drag it down again
  const finalReport = leaf === 'result';
  // Only dragging the handle stops it. Scrolling or touching the report does not.
  const [due, setDue] = useState(false);
  const [pulled, setPulled] = useState(false);
  useEffect(() => {
    if (!finalReport) return undefined;
    const id = setTimeout(() => {
      chatLog('final report: the sheet grows');
      setDue(true);
    }, reduceMotion ? 0 : COVER_HOLD_MS);
    return () => {
      clearTimeout(id);
      setDue(false);
      setPulled(false);
    };
  }, [finalReport, reduceMotion]);
  const covering = finalReport && due && !pulled;
  const covered = finalReport && (covering || snap === 'expanded');
  useEffect(() => {
    // a new step: automation is on again. Moving steps collapse to peek, everything else sits on the compressed snap.
    userOverride.current = false;
    dragging.current = false;
    played.current = false;
    if (bodyVisible && !wasBody.current) openingUntil.current = Date.now() + OPEN_MS + 250;
    wasBody.current = bodyVisible;
    if (!bodyVisible) return;
    move(scene.mode === 'moving' ? 'peek' : 'compressed');
  }, [scene.stepKey, scene.mode, bodyVisible, move]);
  const onPlayedOnce = useCallback(() => {
    if (played.current) return;
    played.current = true;
    useScene.getState().markPlayed();
    move('compressed'); // after the animation: the compressed snap, never the full sheet
  }, [move]);
  const replay = () => {
    played.current = false;
    userOverride.current = false;
    stageRef.current?.replay();
    sheetRef.current?.snapTo('peek');
  };

  // The 3D canvas is heavy to mount. Mounting it in the same frame the sheet starts to shrink made the screen stutter, so the sheet animates
  // first and the body is drawn (and fades in) a moment later. Moving between body routes keeps it mounted: no delay then.
  const [delayDone, setDelayDone] = useState(false);
  useEffect(() => {
    if (!bodyVisible || reduceMotion) return;
    const id = setTimeout(() => setDelayDone(true), BODY_MOUNT_DELAY_MS);
    return () => {
      clearTimeout(id);
      setDelayDone(false);
    };
  }, [bodyVisible, reduceMotion]);
  const bodyReady = bodyVisible && (reduceMotion || delayDone);

  const redFlag = scene.mode === 'redflag';
  // the movement stage stays mounted through the brief gaps between steps (the route unmounts and mounts again): a new 3D canvas for every
  // answer is what made the transition between movements stutter
  const [lastStage, setLastStage] = useState(scene.stage);
  if (movementStage && scene.stage && scene.stage !== lastStage) setLastStage(scene.stage);
  if (!movementStage && lastStage !== null) setLastStage(null);
  const stage = scene.stage ?? (movementStage ? lastStage : null);
  const moving = scene.mode === 'moving';
  const fullChat = !bodyVisible;
  const screenH = box.h;
  // what the sheet covers at the bottom: the movement stage is framed above it, and the callout, the instruction chip and the buttons stay clear of it
  // under the grown report the body is hidden: it is not re-framed into the strip that is left
  const stageBottom = finalReport && snap === 'expanded' ? Math.round(screenH * 0.5) : sheetH > 0 ? sheetH : Math.round(screenH * 0.4);
  // the layer toggle and the region chip sit behind the expanded sheet: they are not drawn then (no edge peeking out)
  const showTools = bodyVisible && snap !== 'expanded';
  const showCallout = bodyVisible && !movementStage && !!label && !!selection && TAPPABLE.has(leaf) && status === 'ready';
  const changeLayer = (l: BodyLayer) => {
    setLayer(l);
    stageRef.current?.setLayer(l);
    if (leaf === 'body') setSelection(null); // a spot chosen in one layer is cleared when the layer changes
  };
  const topPad = insets.top + 8;
  // ---- new chat UI (flag): compact state, composer, "See the body", keyboard ----
  const chatUi = chatUiEnabled();
  const sheetChat = useScene((s) => s.sheet?.chat ?? null);
  const keyboard = useKeyboardHeight();
  const lift = chatUi ? composerBottomOffset(Platform.OS, keyboard) : 0;
  const compact = chatUi && isCompact(bodyVisible, snap, sheetH, screenH);
  // the message box is where a picked answer is sent from, so it is there for every question; typing in it is a separate permission
  const showComposer = chatUi && !!sheetChat;
  // a proposal waiting for a tap belongs to its own question: when another question is on screen it is dropped (nothing is recorded)
  const chatQuestionId = sheetChat?.question.id ?? null;
  useEffect(() => supersedeExcept(chatQuestionId), [chatQuestionId]);
  const typedAllowed = !!sheetChat?.onFreeText && composerAllowed(sheetChat.question, selection?.regionId);
  // typing is also off, with the reason shown first, when the app already knows the words could not be checked
  const typedOff = useTypedCheck(chatUi && typedAllowed, sheetChat?.question ?? null, selection?.regionId);
  const canType = typedAllowed && !typedOff;
  const draft = useScene((s) => s.draft);
  const processing = useScene((s) => s.processing);
  const showSeeBody = chatUi && bodyVisible && !!sheetChat?.question.needs_body && snap !== 'min';
  const progressValue = Math.round(Math.min(1, Math.max(0.04, scene.progress?.value ?? 0.1)) * 100);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={onLayout}>
      {/* the screen is the body and the chat: no header bar. The status bar icons follow the background behind them. */}
      <StatusBar style={(bodyVisible && !covered) || scheme === 'light' ? 'dark' : 'light'} />
      {/* the body on its solid stage (stageBg follows light or dark mode, Taha's decision 2026-12-05) and the body itself (full screen).
          With no body the chat sits on the app's own background. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {bodyVisible ? (
          <View testID="stage-bg" style={[StyleSheet.absoluteFill, { backgroundColor: colors.stageBg }]} pointerEvents="none" />
        ) : (
          <GradientBackground />
        )}

        {bodyVisible && bodyReady && screenH > 0 ? (
          <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(320)} style={[styles.stage, { top: insets.top + 8 + TOP_ROW + 4, bottom: 0 }]}>
            {movementStage && stage?.pinpoint ? (
              <BodyViewer
                bare
                layer={layer}
                frameInset={stageBottom}
                highlightedIds={[]}
                onSelect={() => undefined}
                onRawPick={stage.pinpoint.onPick}
                focus={stage.pinpoint.focus}
                tintNames={stage.pinpoint.tintNames}
                markers={stage.pinpoint.markers}
                onStatus={setStatus}
              />
            ) : movementStage && stage?.still ? (
              // knee, ankle and lower back: the movement moves on the body where there is a picture for it (movement/legPose.ts); the
              // still body, framed on the region with the structures that may hurt tinted, is shown otherwise and while it loads
              <StaticMovementStage still={stage.still} side={stage.side} layer={layer} frameInset={stageBottom} reduceMotion={reduceMotion} onStatus={setStatus} onPlayedOnce={onPlayedOnce} />
            ) : movementStage && stage?.movement ? (
              <MovementStage
                ref={stageRef}
                bare
                movement={stage.movement}
                side={stage.side}
                paused={stage.paused}
                highlightIds={stage.highlightIds}
                autoFocus={stage.autoFocus}
                labelIds={stage.labelIds}
                approx={stage.approx}
                cameraPreset={stage.cameraPreset}
                levels={stage.levels}
                frameInset={stageBottom}
                levelText={{ higher: t('scene.levelHigh'), moderate: t('scene.levelMedium'), low: t('scene.levelLow') }}
                onPlayedOnce={onPlayedOnce}
                onLayerChange={setLayer}
                style={styles.fill}
              />
            ) : leaf === 'trace' ? (
              <TraceBody layer={layer} frameInset={stageBottom} onStatus={setStatus} />
            ) : (
              <BodyViewer
                bare
                layer={layer}
                frameInset={stageBottom}
                readOnly={!TAPPABLE.has(leaf)}
                highlightedIds={selection ? [selectionKey(selection.regionId, selection.subRegionId)] : []}
                highlightNames={highlightNames}
                anchor={selection?.point ?? null}
                onProject={onProject}
                onSelect={setSelection}
                onMessage={setMessage}
                onStatus={setStatus}
              />
            )}
            {/* Muscle | Bone: a compact floating segmented pill in the top-left of the 3D viewport, only while the body is shown */}
            {showTools ? (
              <View style={[styles.layers, { borderColor: colors.sheetBorder, backgroundColor: colors.sheetSurface, shadowColor: colors.shadow }]} accessibilityLabel={t('layers.title')}>
                <Chip compact label={t('layers.muscle')} selected={layer === 'muscle'} onPress={() => changeLayer('muscle')} />
                <Chip compact label={t('layers.bone')} selected={layer === 'bone'} onPress={() => changeLayer('bone')} />
              </View>
            ) : null}
            {/* the tap callout lives in the body's own coordinate space: the projected point is relative to the 3D view */}
            {showCallout && label ? <Callout label={label} x={px} y={py} facing={facing} width={box.w} height={Math.max(0, screenH - (insets.top + 8 + TOP_ROW + 4))} topInset={8} bottomInset={stageBottom + 8} reduceMotion={reduceMotion} /> : null}
          </Animated.View>
        ) : null}
        {covered ? (
          // the app's own background fades in over the body, which stays mounted underneath
          <Animated.View testID="body-cover" entering={reduceMotion ? undefined : FadeIn.duration(COVER_MS)} style={StyleSheet.absoluteFill} pointerEvents="none">
            <GradientBackground />
          </Animated.View>
        ) : null}
      </View>

      {/* the decluttered header: Back, then the language, the light/dark switch and SOS. The Muscle/Bone toggle floats on the 3D stage; the
          progress and the "talk to a doctor" pill are in the sheet, so the body and the questions have the whole screen. */}
      <View style={[styles.top, { top: topPad }]} pointerEvents="box-none" onLayout={(e: LayoutChangeEvent) => setTopH(topPad + e.nativeEvent.layout.height + 8)}>
        <View style={styles.row}>
          {scene.onBack ? <FloatingControl icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} label={t('common.back')} onPress={scene.onBack} /> : null}
          <View style={styles.grow} />
          <LanguageMenu />
          <FloatingControl
            testID="theme-toggle"
            icon={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'}
            label={scheme === 'dark' ? t('ux.themeToLight') : t('ux.themeToDark')}
            onPress={() => setPref(scheme === 'dark' ? 'light' : 'dark')}
          />
          <SosButton />
        </View>
        {/* offline: amber, and only when the phone says so (the assessment is kept on the phone either way) */}
        <OfflineBanner />
        {label && (fullChat || showTools) ? (
          <View style={styles.row}>
            <Chip tone="region" icon="locate" label={label} />
          </View>
        ) : null}
        {leaf !== 'urgent' && leaf !== 'region-unavailable' ? <RegionReviewNotice regionId={selection?.regionId} /> : null}
      </View>
      {bodyVisible && !movementStage && message !== 'none' ? (
        <View style={[styles.note, { backgroundColor: colors.sheetSurface, borderColor: colors.sheetBorder, top: topH + (showTools ? 56 : 0) }]} pointerEvents="none">
          <Text style={[font.caption, { color: colors.text }]}>{message === 'outOfScope' ? outOfScopeMessage() : t('body.tapArea')}</Text>
        </View>
      ) : null}

      {/* movement controls, bottom right of the body, as in the original; the instruction chip (with the safety line) stays while the sheet is collapsed */}
      {bodyVisible && !covered && movementStage && stage && !stage.still ? (
        <View style={[styles.actions, { bottom: stageBottom + 12 }]} pointerEvents="box-none">
          {!stage.paused ? <FloatingControl icon="refresh" label={t('movement.replay')} onPress={replay} /> : null}
          {stage.autoFocus && stage.highlightIds.length > 0 ? <FloatingControl icon="scan" label={t('movement.refocus')} onPress={() => stageRef.current?.refocus()} /> : null}
          <FloatingControl icon="locate" label={t('movement.resetView')} onPress={() => stageRef.current?.resetView()} />
        </View>
      ) : null}
      {bodyVisible && moving && scene.instruction ? (
        <View style={[styles.chipWrap, { bottom: stageBottom + 12 }]} pointerEvents="box-none">
          <GlassCard padding={14} radius={24} style={{ backgroundColor: colors.sheetSurface, borderColor: colors.cautionBorder }}>
            <Text style={[font.body, { color: colors.text, fontWeight: '800' }]} accessibilityRole="header">
              {scene.instruction}
            </Text>
            <View style={styles.demoRow}>
              <Ionicons name="warning-outline" size={18} color={colors.cautionBase} />
              <Text style={[font.caption, { color: colors.caution, flex: 1 }]} accessibilityRole="alert">
                {t('moveSafely')}
              </Text>
            </View>
          </GlassCard>
        </View>
      ) : null}

      {screenH > 0 ? (
        <SheetLayer enabled={chatUi} lift={lift}>
        <GlassSheet
          ref={sheetRef}
          screenHeight={screenH - lift}
          topInset={topPad + TOP_ROW + (fullChat && label ? 60 : 8)}
          fitContent={fitContent + (chatUi ? boxH : 0)}
          allowPeek={moving}
          fullScreen={fullChat}
          alert={redFlag}
          caution={scene.mode === 'caution'}
          reduceMotion={reduceMotion}
          cover={covering}
          onUserInteract={() => {
            mark();
            if (finalReport) {
              setDue(true);
              setPulled(true);
            }
          }}
          onFitChange={() => {
            // a new question changes how tall the sheet must be to show it and its options at one glance
            // the final report keeps its own height: new lines in it (a choice, a reply) must not shrink it
            if (bodyVisible && !finalReport && Date.now() > openingUntil.current) move(scene.mode === 'moving' ? 'peek' : 'compressed');
          }}
          onSettle={(s, byUser, height) => {
            setSnap(s);
            setSheetH(height);
            if (byUser) userOverride.current = true;
            dragging.current = false;
          }}
          header={
            <View>
              {/* the assistant's name with the gate's "checking" pulse, then the phase and the progress line */}
              <View style={styles.aiRow}>
                <PulseOrb active={processing} size={10} testID="ai-pulse" />
                <Text style={[font.caption, { color: colors.text, fontWeight: '800' }]} numberOfLines={1}>{t('ux.aiName')}</Text>
                {processing ? <Text style={[font.caption, styles.shrink, { color: colors.muted }]} numberOfLines={1} accessibilityLiveRegion="polite">{t('ux.checking')}</Text> : null}
              </View>
              <View style={styles.progressRow} accessible accessibilityRole="progressbar" accessibilityLabel={scene.progress?.label ?? t('scene.phasePoint')}>
                <Text style={[font.caption, { color: colors.muted, fontWeight: '700' }]} numberOfLines={1}>
                  {scene.progress?.label ?? t('scene.phasePoint')}
                </Text>
                <View style={[styles.line, { backgroundColor: colors.track }]}>
                  <ProgressFill value={progressValue} color={redFlag ? colors.danger : colors.accentFill} />
                </View>
              </View>
              <View style={styles.sheetHeader}>
                <FloatingControl icon="information-circle-outline" label={t('scene.legend')} onPress={() => setLegend(true)} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('scene.talkDoctor')} onPress={() => router.push('/report/doctor')} style={({ pressed }) => [styles.doctorPill, { borderColor: colors.accentFill, backgroundColor: colors.accentTint }, pressed && styles.pressed]}>
                  <Ionicons name="medkit-outline" size={16} color={colors.accentText} />
                  <Text style={[font.caption, { color: colors.accentText, fontWeight: '800' }]} numberOfLines={1}>
                    {t('scene.talkDoctor')}
                  </Text>
                </Pressable>
                <View style={styles.grow} />
              </View>
            </View>
          }
        >
          {chatUi ? (
            <View style={styles.fill}>
              <View style={styles.fill}>
                <ChatList afterConfirm={!TAPPABLE.has(leaf) && leaf !== 'intro' && leaf !== 'sex' && leaf !== 'fork'} safetyStep={SAFETY_ROUTES.has(leaf)} reduceMotion={reduceMotion} bottomPad={showComposer ? 8 : Math.max(insets.bottom, 24) + 8} onScrollUser={mark} onCurrentHeight={setFitContent} chatUi compact={compact} />
              </View>
              {showComposer && sheetChat ? (
                <View style={[styles.composer, { paddingBottom: lift > 0 ? 8 : Math.max(insets.bottom, 12) }]} onLayout={(e: LayoutChangeEvent) => setBoxH(Math.round(e.nativeEvent.layout.height))}>
                  {typedOff ? <Text style={[font.caption, { color: colors.muted, paddingBottom: 6 }]} accessibilityLiveRegion="polite">{t(typedOff)}</Text> : null}
                  <LiveComposer
                    compact={compact}
                    leading={
                      showSeeBody ? (
                        <SeeBodyPill
                          iconOnly
                          onPress={() => {
                            mark(); // the patient asked for this: the sheet's own automation must not move it back
                            sheetRef.current?.snapTo('min');
                          }}
                        />
                      ) : null
                    }
                    draft={draft}
                    canType={canType}
                    processing={processing}
                    onSendDraft={() => useScene.getState().sendDraft()}
                    onSendText={(text) => sheetChat.onFreeText?.(text)}
                    reduceMotion={reduceMotion}
                  />
                </View>
              ) : null}
            </View>
          ) : (
            <ChatList afterConfirm={!TAPPABLE.has(leaf) && leaf !== 'intro' && leaf !== 'sex' && leaf !== 'fork'} safetyStep={SAFETY_ROUTES.has(leaf)} reduceMotion={reduceMotion} bottomPad={Math.max(insets.bottom, 24) + 8} onScrollUser={mark} onCurrentHeight={setFitContent} chatUi={false} compact={false} />
          )}
        </GlassSheet>
        </SheetLayer>
      ) : null}
      <Legend visible={legend} onClose={() => setLegend(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bottomAnchor: BOTTOM_ANCHOR,
  sheetLayer: { position: 'absolute', top: 0, start: 0, end: 0 },
  seeBody: { paddingHorizontal: 16, paddingTop: 6 },
  composer: { paddingHorizontal: 16, paddingTop: 6 },
  gap: { height: 10 },
  current: { gap: 10 },
  listContent: { paddingHorizontal: 16, paddingTop: 4 },
  stage: { position: 'absolute', start: 0, end: 0 },
  top: { position: 'absolute', start: 12, end: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grow: { flex: 1 },
  progressRow: { gap: 6, paddingHorizontal: 4, paddingBottom: 6 },
  line: { height: 3, borderRadius: 2, overflow: 'hidden' },
  lineFill: { height: 3, borderRadius: 2 },
  demoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dismiss: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  // floating segmented Muscle | Bone pill, top-left of the 3D viewport (start follows RTL)
  layers: { position: 'absolute', top: 8, start: 12, flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, borderWidth: 1,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 4 },
  note: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, maxWidth: '90%' },
  aiRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2, paddingBottom: 6 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.97 }] },
  actions: { position: 'absolute', end: 12, gap: 8 },
  chipWrap: { position: 'absolute', start: 16, end: 72 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 5 },
  doctorPill: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1 },
  pill: { position: 'absolute', alignSelf: 'center', bottom: 16, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 22 },
});
