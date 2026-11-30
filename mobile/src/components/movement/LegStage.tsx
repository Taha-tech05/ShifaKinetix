// The moving picture of a knee, ankle or lower-back movement on the real 3D body. The angles are draft test values
// (movement/legPose.ts): it shows the written step and measures nothing. Until the body is ready, and if it cannot be drawn, the
// still picture given as `fallback` is shown. With reduced motion the far end of the movement is shown without moving.
import { Canvas, useFrame } from '@react-three/fiber/native';
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import * as THREE from 'three';
import { farTime, LEG_MOVEMENTS, legTransforms, PIECES, resistArrow, seatBox } from '../../movement/legPose';
import type { LegMovement } from '../../movement/legPose';
import type { Side } from '../../movement/rig';
import type { BodyLayer, BodySex } from '../../regions/types';
import type { LoadedPack } from '../../screens/model3d/loadPack';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { applyFraming, newFraming } from '../body3d/framing';
import { buildLegSegments } from '../body3d/legBuild';
import { StudioLights } from '../body3d/StudioLights';
import { usePack } from '../body3d/usePack';
import { useScreenFocused } from '../body3d/useScreenFocused';
import { VIEWER_FOV } from '../body3d/viewerSetup';

/** Where the viewer starts: from the painful side and a little in front, or from the front. Radians; 0 faces the body. */
export const startYaw = (m: LegMovement, side: Side): number => (m.view === 'front' ? 0 : side === 'right' ? -1.25 : 1.25);
const ARROW_LENGTH = 0.18;

type View3 = { yaw: number; zoom: number };

function setMatrix(g: THREE.Group, m: number[]) {
  g.matrix.fromArray(m);
  g.matrixWorldNeedsUpdate = true;
}

function Scene({ pack, movement, side, sex, layer, tintNames, still, frameInset, view, seatColor, arrowColor }: {
  pack: LoadedPack; movement: LegMovement; side: Side; sex: BodySex; layer: BodyLayer; tintNames: string[]; still: boolean;
  frameInset: number; view: React.MutableRefObject<View3>; seatColor: string; arrowColor: string;
}) {
  const key = tintNames.join('|');
  const built = useMemo(() => buildLegSegments(pack, layer, sex, new Set(tintNames)), [pack, layer, sex, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => built.dispose(), [built]);
  const time = useRef(0);
  const framing = useMemo(() => newFraming(), []);
  const arrow = useMemo(() => (movement.resist
    ? new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), ARROW_LENGTH, new THREE.Color(arrowColor), 0.06, 0.045) : null), [movement, arrowColor]);
  useEffect(() => () => arrow?.dispose(), [arrow]);
  const seat = useMemo(() => (movement.support === 'seated' || movement.frames[0].pose.painful.hip === 90 ? seatBox(side, sex) : null), [movement, side, sex]);
  const seated = movement.support === 'seated';

  useFrame(({ camera, size }, dt) => {
    time.current = still ? farTime(movement) : (time.current + Math.min(dt, 0.1) / movement.loopSeconds) % 1;
    const { pieces } = legTransforms(movement, time.current, side, sex);
    for (const name of PIECES) {
      setMatrix(built.groups[name], pieces[name]);
    }
    if (arrow) {
      const a = resistArrow(movement, time.current, side, sex);
      if (a) {
        arrow.position.set(a.at[0] - a.direction[0] * ARROW_LENGTH, a.at[1], a.at[2]);
        arrow.setDirection(new THREE.Vector3(...a.direction));
      }
    }
    // the whole body stays in view: a seated body is lower than a standing one
    const height = seated ? 1.45 : 1.95;
    const middle = seated ? 0.64 : 0.86;
    const distance = ((height / 2) / Math.tan(THREE.MathUtils.degToRad(VIEWER_FOV / 2))) * 1.12 / view.current.zoom;
    camera.position.set(Math.sin(view.current.yaw) * distance, middle + 0.12, Math.cos(view.current.yaw) * distance);
    camera.lookAt(0, middle, seated ? 0.1 : 0);
    applyFraming(camera as THREE.PerspectiveCamera, size, frameInset, framing, dt);
  });

  return (
    <>
      <StudioLights />
      <primitive object={built.root} />
      {seat ? (
        <mesh position={seat.centre}>
          <boxGeometry args={seat.size} />
          <meshStandardMaterial color={seatColor} />
        </mesh>
      ) : null}
      {arrow ? <primitive object={arrow} /> : null}
    </>
  );
}

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export interface LegStageProps {
  movementId: string;
  side: Side;
  layer: BodyLayer;
  /** Meshes of the structures that may be involved. */
  tintNames: string[];
  frameInset?: number;
  reduceMotion: boolean;
  /** The still picture, shown while loading and when 3D is not available. */
  fallback: ReactNode;
}

/** One finger turns the body, two fingers zoom. */
export function LegStage({ movementId, side, layer, tintNames, frameInset = 0, reduceMotion, fallback }: LegStageProps) {
  const movement = LEG_MOVEMENTS[movementId];
  const sex = useSession((s) => s.sex) ?? 'male';
  const focused = useScreenFocused();
  const state = usePack(!!movement && focused && process.env.EXPO_PUBLIC_DISABLE_3D !== '1');
  const [failed, setFailed] = useState(false);
  const { colors } = useTheme();
  const t = useT();
  const view = useRef<View3>({ yaw: movement ? startYaw(movement, side) : 0, zoom: 1 });
  const touch = useRef({ x: 0, pinch: 0 });
  useEffect(() => {
    if (movement) view.current = { yaw: startYaw(movement, side), zoom: 1 };
  }, [movement, side]);
  const responder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- the gesture handler reads the refs on touch events, not during render
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e: GestureResponderEvent) => { touch.current = { x: e.nativeEvent.pageX, pinch: 0 }; },
        onPanResponderMove: (e: GestureResponderEvent) => {
          const fingers = e.nativeEvent.touches;
          if (fingers.length >= 2) {
            const d = Math.hypot(fingers[0].pageX - fingers[1].pageX, fingers[0].pageY - fingers[1].pageY);
            if (touch.current.pinch > 0) view.current.zoom = Math.min(3, Math.max(0.5, view.current.zoom * (d / touch.current.pinch)));
            touch.current.pinch = d;
            return;
          }
          touch.current.pinch = 0;
          view.current.yaw -= (e.nativeEvent.pageX - touch.current.x) * 0.01;
          touch.current.x = e.nativeEvent.pageX;
        },
      }),
    [],
  );

  if (!movement || failed || state.status !== 'ready' || !state.pack || !focused) return <>{fallback}</>;
  return (
    // one named picture for a screen reader: the 3D canvas has nothing of its own to read
    <View style={styles.fill} accessible accessibilityRole="image" accessibilityLabel={t(reduceMotion ? 'movement.pictureStill' : 'movement.pictureMoving')}
      {...responder.panHandlers}>
      <Boundary onError={() => setFailed(true)}>
        <Canvas camera={{ fov: VIEWER_FOV, near: 0.05, far: 50, position: [0, 1, 4] }}>
          <Scene pack={state.pack} movement={movement} side={side} sex={sex} layer={layer} tintNames={tintNames} still={reduceMotion}
            frameInset={frameInset} view={view} seatColor={colors.muted} arrowColor={colors.caution} />
        </Canvas>
      </Boundary>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
