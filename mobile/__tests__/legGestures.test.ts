// Turning the moving leg: the 3D canvas takes a touch first, so the view has to ask for the move, or nothing can be rotated.
import { legGestures } from '../src/components/movement/legGestures';

const at = (x: number, y: number, touches = 1, gap = 0) =>
  ({ nativeEvent: { pageX: x, pageY: y, touches: touches === 1 ? [{ pageX: x, pageY: y }] : [{ pageX: x, pageY: y }, { pageX: x + gap, pageY: y }] } }) as never;
const make = () => {
  const view = { current: { yaw: 0, pitch: 0, zoom: 1 } };
  const g = legGestures(view, { current: { x: 0, y: 0, pinch: 0 } });
  g.onPanResponderGrant(at(100, 100));
  return { view, g };
};

test('it asks for the touch on a move, and does not give it back', () => {
  const { g } = make();
  expect(g.onMoveShouldSetPanResponder()).toBe(true);
  expect(g.onPanResponderTerminationRequest()).toBe(false);
});

test('a sideways drag turns the body and an up or down drag tilts the view, within limits', () => {
  const { view, g } = make();
  g.onPanResponderMove(at(200, 100));
  expect(view.current.yaw).toBeCloseTo(-1);
  g.onPanResponderMove(at(200, 2000));
  expect(view.current.pitch).toBeCloseTo(1.1);
  g.onPanResponderMove(at(200, -4000));
  expect(view.current.pitch).toBeCloseTo(-0.35);
});

test('two fingers zoom, and lifting one does not make the view jump', () => {
  const { view, g } = make();
  g.onPanResponderMove(at(100, 100, 2, 100));
  g.onPanResponderMove(at(100, 100, 2, 200));
  expect(view.current.zoom).toBeCloseTo(2);
  g.onPanResponderMove(at(400, 400));
  expect(view.current.yaw).toBe(0);
});
