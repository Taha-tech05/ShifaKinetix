import { useEffect } from 'react';
import { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { ENTER_OFFSET, SPRING } from './motion';

/**
 * A new message slides up a short distance while it fades in, on a spring without overshoot.
 * Only opacity and translateY change, on the UI thread. With reduce motion (or animate=false) the message is simply there.
 */
export function useEnterStyle(animate: boolean, reduceMotion: boolean) {
  const still = !animate || reduceMotion;
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    p.value = still ? 1 : withSpring(1, SPRING);
  }, [still, p]);
  return useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: (1 - p.value) * ENTER_OFFSET }] }));
}
