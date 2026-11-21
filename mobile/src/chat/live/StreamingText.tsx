import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

/** Streaming pace: about 110 ms a word (a 12-word question takes about 1.3 s), never longer than 5 s for the whole question. */
export const WORD_MS = 110;
export const MAX_STREAM_MS = 5000;
/** The soft leading edge is this many words wide: several words are fading in at once, like the reference. */
const EDGE = 3.2;

/** How long the question takes to appear. Pure, so it can be tested. */
export function streamDuration(words: number): number {
  return Math.min(MAX_STREAM_MS, Math.max(0, words) * WORD_MS);
}

/** Opacity of the word at `index` when `progress` words have been revealed. Pure; 0 = hidden, 1 = shown. */
export function wordOpacity(progress: number, index: number): number {
  'worklet'; // called from useAnimatedStyle, which runs on the UI thread: a plain JS function cannot be called there
  return Math.max(0, Math.min(1, (progress - index) / EDGE));
}

function Word({ index, progress, children, style }: { index: number; progress: SharedValue<number>; children: string; style?: StyleProp<TextStyle> }) {
  // opacity only, on the UI thread
  const anim = useAnimatedStyle(() => ({ opacity: wordOpacity(progress.value, index) }));
  return (
    <Animated.View style={anim}>
      <Text style={style}>{children}</Text>
    </Animated.View>
  );
}

interface Props {
  text: string;
  style?: StyleProp<TextStyle>;
  /** Reveal word by word. Off for red-flag questions and with reduce motion: the whole text is simply there. */
  stream: boolean;
}

/**
 * A question that streams in, word by word, each word fading in softly. Screen readers get the whole text at once (the words are hidden
 * from them), so nothing is read piece by piece.
 */
export function StreamingText({ text, style, stream }: Props) {
  const lines = useMemo(() => text.split('\n').map((l) => l.split(/\s+/).filter(Boolean)), [text]);
  const count = useMemo(() => lines.reduce((n, l) => n + l.length, 0), [lines]);
  // every word gets its running number once, outside the render
  const numbered = useMemo(() => {
    let n = 0;
    return lines.map((words) => words.map((w) => ({ w, i: n++ })));
  }, [lines]);
  const progress = useSharedValue(stream ? 0 : count + EDGE);

  useEffect(() => {
    if (!stream) {
      progress.value = count + EDGE;
      return;
    }
    progress.value = 0;
    progress.value = withTiming(count + EDGE, { duration: streamDuration(count), easing: Easing.linear });
  }, [stream, count, progress]);

  if (!stream) return <Text style={style}>{text}</Text>;

  return (
    <View testID="streaming-text" accessible accessibilityLabel={text} importantForAccessibility="yes" style={styles.block}>
      {numbered.map((words, li) => (
        <View key={li} style={styles.line} importantForAccessibility="no-hide-descendants">
          {words.map(({ w, i }) => (
            <Word key={i} index={i} progress={progress} style={style}>
              {`${w} `}
            </Word>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { alignSelf: 'stretch' },
  line: { flexDirection: 'row', flexWrap: 'wrap' },
});
