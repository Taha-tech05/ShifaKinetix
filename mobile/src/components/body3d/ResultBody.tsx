import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../ui/ThemeProvider';
import { BodyFigure } from '../BodyFigure';
import { Body3D } from './Body3D';
import { StageFallback, StageLoading } from './StageStatus';
import { usePack } from './usePack';
import { useScreenFocused } from './useScreenFocused';

const FORCE_PLAIN = process.env.EXPO_PUBLIC_DISABLE_3D === '1';

/**
 * Read-only 3D body for the result screen: the muscles that may be involved are highlighted. No taps. If the 3D
 * body is not available, a plain figure is shown instead (with "Reload 3D View") and the list below the figure carries the result.
 */
export function ResultBody({ highlightNames, initialYaw = 0, height = 260 }: { highlightNames: string[]; initialYaw?: number; height?: number }) {
  const { colors } = useTheme();
  const focused = useScreenFocused();
  const state = usePack(!FORCE_PLAIN && focused);
  const [firstFrame, setFirstFrame] = useState(false);
  if (FORCE_PLAIN) return <BodyFigure height={height} />;
  if (state.status === 'failed') {
    return (
      <View style={styles.failed}>
        <BodyFigure height={height} />
        {state.reload ? <StageFallback onReload={() => { setFirstFrame(false); state.reload?.(); }} /> : null}
      </View>
    );
  }
  return (
    <View style={[styles.box, { height, backgroundColor: colors.stageBg, borderColor: colors.line }]}>
      {state.pack && focused ? <Body3D pack={state.pack} layer="muscle" highlightNames={highlightNames} initialYaw={initialYaw} onFirstFrame={() => setFirstFrame(true)} /> : null}
      {!state.pack || !firstFrame ? <StageLoading compact={height < 260} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 24, overflow: 'hidden', borderWidth: 1 },
  failed: { gap: 8 },
});
