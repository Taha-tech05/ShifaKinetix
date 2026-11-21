import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { chatLog } from './devLog';

/** The phone's "reduce motion" setting, kept up to date. Same behaviour as the one inside SceneHost (which is not exported). */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        chatLog('phone reduce-motion setting =', v, v ? '(streaming, typing dots and the orb are switched off)' : '');
        setReduce(v);
      })
      .catch(() => undefined);
    const sub = (AccessibilityInfo as unknown as { addEventListener?: (n: string, f: (v: boolean) => void) => { remove: () => void } }).addEventListener?.('reduceMotionChanged', setReduce);
    return () => sub?.remove();
  }, []);
  return reduce;
}
