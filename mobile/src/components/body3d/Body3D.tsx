// 3D body for BodyViewer and the result screen. Shows the lite pack (one merged mesh per layer+region) and reports taps.
// Taps are resolved with pickPack (triangle ranges), not three's raycaster over every mesh.
// What is highlighted is decided by the parent (highlightNames), so one structure (exact mode), a whole area (region
// mode) or several result candidates can be shown with the same code.
import { Canvas, useFrame } from '@react-three/fiber/native';
import { useEffect, useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import * as THREE from 'three';
import { useReducedMotion } from 'react-native-reanimated';
import { applyLayer, resolveRay } from '../../regions/select';
import { pickPack } from '../../screens/model3d/pick';
import type { BodyLayer, BodySelection, BodySex, Point3D } from '../../regions/types';
import { disposeOutline, highlightMesh, makeOutline, OUTLINE_WIDTH, restoreMesh } from '../../screens/model3d/loadPack';
import type { LoadedPack } from '../../screens/model3d/loadPack';
import { addSample, endStroke, newDrawQueue, takeForFrame } from './drawQueue';
import type { DrawQueue } from './drawQueue';
import { applyFraming, newFraming } from './framing';
import { StudioLights } from './StudioLights';
import { VIEWER_FOV as FOV } from './viewerSetup';

/** More outlines than this is too many extra meshes for a phone; the fill highlight still shows. */
const MAX_OUTLINES = 60;
/** Share of the zone tint blended into the original colours: translucent, the muscle shading still shows through. */
const TINT_MIX = 0.55;
/**
 * Candidate glow (redesign, 2026-12-05): a thin translucent shell over each narrowed candidate muscle whose opacity breathes
 * between PULSE_LO and PULSE_HI of GLOW_MAX on a sine clock in the frame loop (one shared material: one number per frame, no React
 * state). Purely visual: which meshes are tinted is unchanged. Off under reduced motion, where the static tint alone shows them.
 */
const PULSE_LO = 0.35;
const PULSE_HI = 0.85;
const PULSE_SECONDS = 1.8;
const GLOW_MAX = 0.45;
/** Pulse amount (PULSE_LO..PULSE_HI) at a time in seconds: a smooth sine breath. */
export function pulseAt(seconds: number): number {
  const s = 0.5 - 0.5 * Math.cos((seconds / PULSE_SECONDS) * Math.PI * 2);
  return PULSE_LO + (PULSE_HI - PULSE_LO) * s;
}

type Control = {
  yaw: number;
  pitch: number;
  distance: number;
  baseDistance: number;
  tap: { x: number; y: number } | null;
  /** 0 = whole body, 1 = fully on the focus point; eases. */
  focusAmt: number;
  lastFocus: BodyFocus | null;
};

/** What a tap did: a shoulder selection, a tap on another body area (full project), or nothing. */
export type PickResult = { type: 'selection'; selection: BodySelection } | { type: 'outOfScope'; packRegion: string } | { type: 'none' };

/** Screen position of a model-space point, for a label that follows it. `facing` is 1 when the point faces the camera and 0 when it has turned away. */
export interface ProjectedPoint {
  x: number;
  y: number;
  facing: number;
}

/** What drawing reports: each surface the finger passed over (null: off the body), then the end or cancel of the stroke. */
export interface DrawHandlers {
  onSample: (hit: { point: Point3D; meshName: string } | null) => void;
  onStrokeEnd: () => void;
  onStrokeCancel: () => void;
}

/** Where the camera looks: the point glides to the middle of the free area and the view zooms in. Null/undefined = the whole body. */
export interface BodyFocus {
  /** Model-space point to centre. */
  point: Point3D;
  /** 1 = the whole-body distance, 2 = twice as close. */
  zoom: number;
  /** Turn the body to this angle (radians) when the focus is set; the patient can turn it again afterwards. */
  yaw?: number;
}

export interface Body3DProps {
  focus?: BodyFocus | null;
  /** Model-space points to mark with a soft patch (the spots the patient pointed at), drawn on top of the body. */
  markers?: Point3D[];
  markerColor?: string;
  /** Pixels at the bottom of the canvas that something (the chat sheet) covers: the whole body is framed in the rest, see framing.ts. */
  frameInset?: number;
  /** A model-space point to follow on screen (the tapped point). With onProject, called about 30 times a second, never through React state. */
  anchor?: Point3D | null;
  onProject?: (p: ProjectedPoint | null) => void;
  /** Screen-reader label of the touch area (the tap target). */
  accessibilityLabel?: string;
  pack: LoadedPack;
  layer: BodyLayer;
  /** Which body the pack is (the shoulder joint positions used to label a tap differ). Male when omitted. */
  sex?: BodySex;
  /** Mesh names to show highlighted (cyan fill and outline). */
  highlightNames?: string[];
  /** Mesh names of a zone to shade with ONE uniform translucent tint (tintColor, a hex colour from the theme). No outline meshes, so it is cheap. Cleared when the list is empty or the body unmounts. */
  tintNames?: string[];
  /** Qualitative narrowing strength per tint mesh, used to vary how strongly each possible muscle is highlighted. */
  tintLevels?: Record<string, 'low' | 'moderate' | 'higher'>;
  /** Frame the camera on the tinted meshes (the possible muscles) instead of the fixed `focus` point; `focus` keeps the turn and the least zoom. */
  focusTint?: boolean;
  /** Possible muscles to label: each one's meshes; its centre is followed on screen and reported with onLabels (Taha's decision, 2026-12-05). */
  labels?: { id: string; meshNames: string[] }[];
  /** Screen positions (px, inside the canvas) of the labels' centres, a few times a second and only when they moved. */
  onLabels?: (points: { id: string; x: number; y: number }[]) => void;
  tintColor?: string;
  /** Turn the body at the start, in radians. 0 faces the viewer. */
  initialYaw?: number;
  /** Omit for a read-only view (result screen): taps then do nothing. */
  onPick?: (result: PickResult) => void;
  /** Present: one finger draws on the body and the body does not turn; two fingers zoom. Taps do nothing then. */
  draw?: DrawHandlers | null;
  /** Turn the body to this angle (radians). A new `n` turns it again. */
  turn?: { yaw: number; n: number } | null;
  onFirstFrame: () => void;
}

type Highlighted = { part: LoadedPack['parts'][number]; index: number; outline: THREE.Mesh | null };

function Scene({ pack, layer, sex, highlightNames, tintNames, tintLevels, focusTint, labels, onLabels, tintColor, onPick, onFirstFrame, control, anchor, onProject, frameInset = 0, focus, markers, markerColor, draw, queue }: Body3DProps & { control: React.MutableRefObject<Control>; queue: React.MutableRefObject<DrawQueue> }) {
  const framing = useMemo(() => newFraming(), []);
  const projectTmp = useMemo(() => ({ p: new THREE.Vector3(), cam: new THREE.Vector3() }), []);
  const pivot = useRef<THREE.Group>(null);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const highlighted = useRef<Highlighted[]>([]);
  const frames = useRef(0);

  const fitted = useMemo(() => {
    const { min, max } = pack.meta.bbox;
    const lo = new THREE.Vector3(...min);
    const hi = new THREE.Vector3(...max);
    const size = hi.clone().sub(lo);
    const distance = (1 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))) * 1.25;
    return { center: lo.clone().add(hi).multiplyScalar(0.5), scale: 2 / size.y, distance };
  }, [pack]);

  // mesh name -> part and index, built once per pack
  const meshIndex = useMemo(() => {
    const m = new Map<string, { part: LoadedPack['parts'][number]; index: number }>();
    for (const part of pack.parts) part.names.forEach((n, index) => m.set(n, { part, index }));
    return m;
  }, [pack]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- the camera control is a mutable ref shared with the gesture handler and the frame loop
    control.current.baseDistance = fitted.distance;
    control.current.distance = fitted.distance;
  }, [fitted, control]);

  const clearHighlight = () => {
    for (const h of highlighted.current) {
      restoreMesh(h.part, h.index);
      disposeOutline(h.outline);
    }
    highlighted.current = [];
  };

  // Only the chosen layer is shown and can be hit.
  useEffect(() => {
    applyLayer(pack.parts, layer);
  }, [pack, layer]);

  // Highlight exactly the meshes the parent names, and only the ones in the visible layer.
  const key = (highlightNames ?? []).join('|');
  useEffect(() => {
    clearHighlight();
    const next: Highlighted[] = [];
    const names = highlightNames ?? [];
    for (const n of names) {
      const e = meshIndex.get(n);
      if (!e || !e.part.mesh.visible) continue;
      highlightMesh(e.part, e.index);
      let outline: THREE.Mesh | null = null;
      if (names.length <= MAX_OUTLINES) {
        outline = makeOutline(e.part, e.index);
        e.part.mesh.parent?.add(outline);
      }
      next.push({ part: e.part, index: e.index, outline });
    }
    highlighted.current = next;
  }, [pack, layer, key, meshIndex]);
  useEffect(() => clearHighlight, []);

  // The pointed zone: one uniform translucent tint over every mesh of its sub-regions (reuses the loaded meshes, only recolours vertex ranges)
  const tinted = useRef<Highlighted[]>([]);
  const tintKey = `${tintColor ?? ''}|${(tintNames ?? []).join('|')}|${JSON.stringify(tintLevels ?? {})}`;
  useEffect(() => {
    for (const h of tinted.current) restoreMesh(h.part, h.index);
    tinted.current = [];
    if (!tintNames || tintNames.length === 0 || !tintColor) return; // the colour always comes from the theme
    const c = new THREE.Color(tintColor); // Color works in linear space, like the vertex colours
    const tintFor = (name: string) => {
      const level = tintLevels?.[name];
      const mix = level === 'higher' ? 1 : level === 'moderate' ? 0.6 : level === 'low' ? 0.3 : 1;
      return { rgb: [c.r, c.g, c.b] as const, mix: TINT_MIX * mix };
    };
    const next: Highlighted[] = [];
    for (const n of tintNames) {
      const e = meshIndex.get(n);
      if (!e || !e.part.mesh.visible) continue;
      highlightMesh(e.part, e.index, tintFor(n));
      next.push({ part: e.part, index: e.index, outline: null });
    }
    tinted.current = next;
  }, [pack, layer, tintKey, meshIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  // The breathing glow over the narrowed candidates (only when the narrowing gave levels: the candidate muscles)
  const reduceMotion = useReducedMotion();
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), []);
  const glows = useRef<THREE.Mesh[]>([]);
  const pulsing = !reduceMotion && !!tintColor && !!tintNames && tintNames.length > 0 && !!tintLevels && Object.keys(tintLevels).length > 0;
  useEffect(() => {
    const clear = () => {
      for (const m of glows.current) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      glows.current = [];
    };
    clear();
    if (!pulsing || !tintNames || tintNames.length > MAX_OUTLINES) return clear;
    glowMat.color.set(tintColor!);
    const next: THREE.Mesh[] = [];
    for (const n of tintNames) {
      const e = meshIndex.get(n);
      if (!e || !e.part.mesh.visible) continue;
      const shell = makeOutline(e.part, e.index, OUTLINE_WIDTH * 0.6);
      (shell.material as THREE.Material).dispose();
      shell.material = glowMat;
      e.part.mesh.parent?.add(shell);
      next.push(shell);
    }
    glows.current = next;
    return clear;
  }, [pack, layer, tintKey, meshIndex, pulsing, glowMat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => glowMat.dispose(), [glowMat]);

  // The possible muscles move as the answers come in: frame them, like the shoulder's stage does. Model-space box of the tinted meshes
  // (positions are stored quantised per part: value / 32767 * half + centre), sampled sparsely; the zoom stays between the region's
  // own framing and 1.6 times it, so the region never leaves the screen.
  const tintFocus = useMemo<BodyFocus | null>(() => {
    if (!focusTint || !focus || !tintNames || tintNames.length === 0) return null;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const n of tintNames) {
      const e = meshIndex.get(n);
      if (!e) continue;
      const { part, index } = e;
      const half = [part.mesh.scale.x, part.mesh.scale.y, part.mesh.scale.z];
      const centre = [part.mesh.position.x, part.mesh.position.y, part.mesh.position.z];
      const start = part.vStart[index];
      const count = part.vCount[index];
      const step = Math.max(1, Math.floor(count / 200));
      for (let v = 0; v < count; v += step) {
        const g = (start + v) * 3;
        for (let a = 0; a < 3; a++) {
          const x = (part.positions[g + a] / 32767) * half[a] + centre[a];
          if (x < lo[a]) lo[a] = x;
          if (x > hi[a]) hi[a] = x;
        }
      }
    }
    if (!Number.isFinite(lo[0])) return null;
    const height = pack.meta.bbox.max[1] - pack.meta.bbox.min[1];
    const extent = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-6);
    const zoom = Math.min(focus.zoom * 1.6, Math.max(focus.zoom, (0.4 * height) / extent));
    return { point: { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2 }, zoom, yaw: focus.yaw };
  }, [focusTint, focus, tintKey, meshIndex, pack]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewFocus = tintFocus ?? focus;

  // label anchors: the model-space centre of each labelled muscle's meshes (sampled sparsely, decoded like the tint focus box)
  const labelKey = (labels ?? []).map((l) => `${l.id}:${l.meshNames.join(',')}`).join('|');
  const labelCentres = useMemo(() => {
    const out: { id: string; point: THREE.Vector3 }[] = [];
    for (const l of labels ?? []) {
      const sum = [0, 0, 0];
      let n = 0;
      for (const name of l.meshNames) {
        const e = meshIndex.get(name);
        if (!e) continue;
        const { part, index } = e;
        const half = [part.mesh.scale.x, part.mesh.scale.y, part.mesh.scale.z];
        const centre = [part.mesh.position.x, part.mesh.position.y, part.mesh.position.z];
        const start = part.vStart[index];
        const count = part.vCount[index];
        const step = Math.max(1, Math.floor(count / 100));
        for (let v = 0; v < count; v += step) {
          const g = (start + v) * 3;
          for (let a = 0; a < 3; a++) sum[a] += (part.positions[g + a] / 32767) * half[a] + centre[a];
          n++;
        }
      }
      if (n > 0) out.push({ id: l.id, point: new THREE.Vector3(sum[0] / n, sum[1] / n, sum[2] / n) });
    }
    return out;
  }, [labelKey, meshIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  const labelsLast = useRef({ at: 0, key: '' });
  useEffect(() => {
    // no labels any more: clear the ones on screen
    if (labelCentres.length === 0 && onLabels && labelsLast.current.key !== '') {
      labelsLast.current.key = '';
      onLabels([]);
    }
  }, [labelCentres, onLabels]);

  useEffect(
    () => () => {
      for (const h of tinted.current) restoreMesh(h.part, h.index);
      tinted.current = [];
    },
    [],
  );

  // eslint-disable-next-line react-hooks/immutability -- imperative three.js highlight bookkeeping kept in a ref
  useFrame(({ camera, size, clock }, dt) => {
    const c = control.current;
    // eslint-disable-next-line react-hooks/immutability -- the shared glow material is a three.js object animated in the frame loop
    if (glows.current.length > 0) glowMat.opacity = GLOW_MAX * pulseAt(clock.elapsedTime);
    if (pivot.current) {
      pivot.current.rotation.y = c.yaw;
      pivot.current.rotation.x = c.pitch;
    }
    // focus: slide the camera sideways and move it closer, so the focus point sits in the middle of the free area
    /* eslint-disable react-hooks/immutability -- the camera control is a mutable ref shared with the gesture handler and the frame loop */
    if (viewFocus) c.lastFocus = viewFocus;
    c.focusAmt += ((viewFocus ? 1 : 0) - c.focusAmt) * Math.min(1, dt * 6);
    if (c.focusAmt < 0.001) c.focusAmt = 0;
    /* eslint-enable react-hooks/immutability */
    let px = 0;
    let py = 0;
    let zoomK = 1;
    if (c.lastFocus && c.focusAmt > 0 && pivot.current) {
      const f = c.lastFocus;
      pivot.current.updateMatrixWorld(true);
      const w = projectTmp.p.set(f.point.x, f.point.y, f.point.z).sub(fitted.center).multiplyScalar(fitted.scale);
      pivot.current.localToWorld(w);
      px = w.x * c.focusAmt;
      py = w.y * c.focusAmt;
      zoomK = 1 + (f.zoom - 1) * c.focusAmt;
    }
    camera.position.set(px, py, c.distance / zoomK);
    camera.lookAt(px, py, 0);
    applyFraming(camera as THREE.PerspectiveCamera, size, frameInset, framing, dt);

    frames.current++;
    if (frames.current === 2) onFirstFrame();

    // follow the anchor on screen: project it with the camera, throttled to every second frame (no React state involved)
    if (anchor && onProject && frames.current % 2 === 0 && pivot.current) {
      const { p, cam } = projectTmp;
      pivot.current.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      // model space -> the fitted group (scale and centre) -> world
      p.set(anchor.x, anchor.y, anchor.z).sub(fitted.center).multiplyScalar(fitted.scale);
      const local = p.clone();
      pivot.current.localToWorld(p);
      p.project(camera);
      // facing: the point is hidden only when it lies clearly behind the body's centre plane as seen from the camera
      // (a point on the side of a shoulder is still visible). 1 = in view, 0 = turned away.
      cam.copy(camera.position);
      pivot.current.worldToLocal(cam);
      const pl = Math.hypot(local.x, local.z);
      const cl = Math.hypot(cam.x, cam.z) || 1;
      const d = pl < 1e-4 ? 1 : (cam.x * local.x + cam.z * local.z) / (cl * pl);
      const facing = Math.min(1, Math.max(0, (d + 0.35) / 0.35));
      onProject({ x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height, facing });
    }

    // label positions: projected a few times a second, reported only when they moved (no React state in the frame loop)
    if (onLabels && labelCentres.length > 0 && pivot.current && clock.elapsedTime - labelsLast.current.at > 0.12) {
      labelsLast.current.at = clock.elapsedTime;
      pivot.current.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const pts = labelCentres.map(({ id, point }) => {
        const q = projectTmp.p.copy(point).sub(fitted.center).multiplyScalar(fitted.scale);
        pivot.current!.localToWorld(q);
        q.project(camera);
        return { id, x: Math.round(((q.x + 1) / 2) * size.width), y: Math.round(((1 - q.y) / 2) * size.height) };
      });
      const k = pts.map((q) => `${q.id}:${q.x}:${q.y}`).join('|');
      if (k !== labelsLast.current.key) {
        labelsLast.current.key = k;
        onLabels(pts);
      }
    }

    // drawing: a few queued samples per frame, in order
    if (draw && queue.current.items.length > 0 && pivot.current) {
      pivot.current.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      for (const item of takeForFrame(queue.current)) {
        if (item.kind === 'end') draw.onStrokeEnd();
        else if (item.kind === 'cancel') draw.onStrokeCancel();
        else {
          raycaster.setFromCamera(new THREE.Vector2((item.x / size.width) * 2 - 1, -(item.y / size.height) * 2 + 1), camera);
          const origin = raycaster.ray.origin;
          const direction = raycaster.ray.direction;
          const hit = pickPack(pack.parts, origin.toArray(), direction.toArray())[0];
          if (!hit) draw.onSample(null);
          else {
            const world = origin.clone().addScaledVector(direction, hit.distance);
            const m = pivot.current.worldToLocal(world).divideScalar(fitted.scale).add(fitted.center);
            draw.onSample({ point: { x: m.x, y: m.y, z: m.z }, meshName: hit.name });
          }
        }
      }
    }

    if (c.tap) {
      const { x, y } = c.tap;
      // eslint-disable-next-line react-hooks/immutability -- imperative three.js highlight bookkeeping kept in a ref
      c.tap = null;
      if (!onPick) return;
      pivot.current?.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      raycaster.setFromCamera(new THREE.Vector2((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1), camera);
      // World point back to model space: undo the pivot turn, then the fit (scale and centre).
      const toModel = (w: Point3D): Point3D => {
        const local = pivot.current ? pivot.current.worldToLocal(new THREE.Vector3(w.x, w.y, w.z)) : new THREE.Vector3(w.x, w.y, w.z);
        const m = local.divideScalar(fitted.scale).add(fitted.center);
        return { x: m.x, y: m.y, z: m.z };
      };
      const r = resolveRay(pack.parts, layer, raycaster.ray.origin.toArray(), raycaster.ray.direction.toArray(), toModel, sex);
      if (r.type === 'selection') onPick({ type: 'selection', selection: r.selection });
      else onPick(r);
    }
  });

  // turn the body to the focus angle once, when the focus is set
  const focusYaw = focus?.yaw;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- the camera control is a mutable ref shared with the gesture handler and the frame loop
    if (focusYaw !== undefined) control.current.yaw = focusYaw;
  }, [focusYaw, control]);

  return (
    <group ref={pivot}>
      <group scale={fitted.scale} position={fitted.center.clone().multiplyScalar(-fitted.scale)}>
        <primitive object={pack.root} />
        {(markers ?? []).map((m, i) => (
          <mesh key={i} position={[m.x, m.y, m.z]} renderOrder={10}>
            <sphereGeometry args={[0.016, 16, 12]} />
            <meshBasicMaterial color={markerColor ?? '#ffffff'} transparent opacity={0.55} depthTest={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** One finger turns (or draws, with `draw`), two fingers zoom, a short still touch is a tap. */
export function Body3D(props: Body3DProps) {
  const control = useRef<Control>({ yaw: props.initialYaw ?? 0, pitch: 0, distance: 5, baseDistance: 5, tap: null, focusAmt: 0, lastFocus: null });
  const touch = useRef({ x0: 0, y0: 0, t0: 0, moved: 0, lastX: 0, lastY: 0, pinch: 0, multi: false });
  const queue = useRef<DrawQueue>(newDrawQueue());
  // the gesture handler is made once: it reads whether drawing is on from here
  const drawing = useRef(false);
  const isDrawing = !!props.draw;
  useEffect(() => {
    drawing.current = isDrawing;
    queue.current = newDrawQueue(); // a change of mode, or a cleared trace, drops whatever was waiting
  }, [isDrawing]);
  const turnKey = props.turn?.n;
  useEffect(() => {
    if (!props.turn) return;
    control.current.yaw = props.turn.yaw;
    control.current.pitch = 0;
  }, [turnKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const responder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- the gesture handler reads the refs on touch events, not during render
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e: GestureResponderEvent) => {
          const n = e.nativeEvent;
          // eslint-disable-next-line react-hooks/purity -- Date.now() is read inside a touch event, not during render
          touch.current = { x0: n.locationX, y0: n.locationY, t0: Date.now(), moved: 0, lastX: n.pageX, lastY: n.pageY, pinch: 0, multi: false };
          if (drawing.current) addSample(queue.current, n.locationX, n.locationY);
        },
        onPanResponderMove: (e: GestureResponderEvent) => {
          const t = touch.current;
          const ts = e.nativeEvent.touches;
          const c = control.current;
          if (ts.length >= 2) {
            if (drawing.current && !t.multi) endStroke(queue.current, 'cancel'); // a second finger cancels the stroke
            t.multi = true;
            const d = Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY);
            if (t.pinch > 0) {
              const next = c.distance * (t.pinch / d);
              c.distance = Math.min(c.baseDistance * 3, Math.max(c.baseDistance * 0.25, next));
            }
            t.pinch = d;
            t.moved = 999;
            return;
          }
          t.pinch = 0;
          const dx = e.nativeEvent.pageX - t.lastX;
          const dy = e.nativeEvent.pageY - t.lastY;
          t.lastX = e.nativeEvent.pageX;
          t.lastY = e.nativeEvent.pageY;
          t.moved += Math.abs(dx) + Math.abs(dy);
          if (drawing.current) { // the body does not turn while drawing; after a pinch the finger left over does nothing
            if (!t.multi) addSample(queue.current, e.nativeEvent.locationX, e.nativeEvent.locationY);
            return;
          }
          c.yaw += dx * 0.01;
          c.pitch = Math.max(-1.2, Math.min(1.2, c.pitch + dy * 0.01));
        },
        onPanResponderRelease: () => {
          const t = touch.current;
          // eslint-disable-next-line react-hooks/purity -- Date.now() is read inside a touch event, not during render
          if (drawing.current) { if (!t.multi) endStroke(queue.current, 'end'); return; }
          // eslint-disable-next-line react-hooks/purity -- Date.now() is read inside a touch event, not during render
          if (!t.multi && t.moved < 12 && Date.now() - t.t0 < 500) control.current.tap = { x: t.x0, y: t.y0 };
        },
      }),
    [],
  );

  return (
    <View style={styles.fill} accessible={props.accessibilityLabel !== undefined} accessibilityLabel={props.accessibilityLabel} {...responder.panHandlers}>
      <Canvas camera={{ position: [0, 0, 5], fov: FOV, near: 0.05, far: 100 }}>
        <StudioLights />
        <Scene {...props} control={control} queue={queue} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
