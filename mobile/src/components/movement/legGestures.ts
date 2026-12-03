// Touch on the moving leg: turn, tilt and zoom. No GL here, so it can be tested.
import type { GestureResponderEvent } from 'react-native';

export type LegView = { yaw: number; pitch: number; zoom: number };

/** How far the view may be tilted, in radians: a little from below, well from above, never over the top. */
const PITCH = { min: -0.35, max: 1.1 };

/**
 * One finger turns the body (sideways) and tilts the view (up and down), two fingers zoom. The 3D canvas takes every touch first and
 * gives it up when asked on a move, so the move must be asked for (as in useViewerGestures): without that nothing turns.
 */
export function legGestures(view: { current: LegView }, touch: { current: { x: number; y: number; pinch: number } }) {
  const from = (e: GestureResponderEvent) => { touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, pinch: 0 }; };
  return {
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: from,
    onPanResponderMove: (e: GestureResponderEvent) => {
      const fingers = e.nativeEvent.touches;
      if (fingers.length >= 2) {
        const d = Math.hypot(fingers[0].pageX - fingers[1].pageX, fingers[0].pageY - fingers[1].pageY);
        if (touch.current.pinch > 0) view.current.zoom = Math.min(3, Math.max(0.5, view.current.zoom * (d / touch.current.pinch)));
        touch.current.pinch = d;
        return;
      }
      // after a pinch, start again from the finger that is left, so the view does not jump
      if (touch.current.pinch > 0) { from(e); return; }
      view.current.yaw -= (e.nativeEvent.pageX - touch.current.x) * 0.01;
      view.current.pitch = Math.min(PITCH.max, Math.max(PITCH.min, view.current.pitch + (e.nativeEvent.pageY - touch.current.y) * 0.006));
      touch.current.x = e.nativeEvent.pageX;
      touch.current.y = e.nativeEvent.pageY;
    },
  };
}
