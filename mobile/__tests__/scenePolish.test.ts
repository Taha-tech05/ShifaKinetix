// Presentation fixes on the live 3D scene: label collision avoidance, the movement's target angle, the sheet's phase glide and the
// layout of the review line and the layer toggle. No clinical value is read or changed here.
import { readFileSync } from 'fs';
import { join } from 'path';
import { LABEL_GAP, stackLabels } from '../src/components/narrowing/LeaderLabels';
import { MOVEMENTS } from '../src/movement/movements';
import { targetElevation } from '../src/movement/pose';

const src = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

describe('stackLabels (leader-label collision avoidance)', () => {
  const boxes = (items: { y: number; h: number }[], ys: number[]) => items.map((it, i) => ({ top: ys[i] - it.h / 2, bottom: ys[i] + it.h / 2 }));

  it('labels whose anchors sit on top of each other are pushed apart by at least the gap', () => {
    const items = [{ y: 300, h: 42 }, { y: 305, h: 42 }, { y: 310, h: 28 }];
    const b = boxes(items, stackLabels(items, 0, 1000)).sort((x, y) => x.top - y.top);
    for (let i = 1; i < b.length; i += 1) expect(b[i].top - b[i - 1].bottom).toBeGreaterThanOrEqual(LABEL_GAP - 0.001);
  });

  it('keeps the input order of the result and leaves a label that fits where its anchor is', () => {
    const ys = stackLabels([{ y: 500, h: 30 }, { y: 100, h: 30 }], 0, 1000);
    expect(ys).toEqual([500, 100]);
  });

  it('stays inside the free band: nothing above the top inset or below the sheet', () => {
    const items = [{ y: 10, h: 30 }, { y: 990, h: 30 }, { y: 995, h: 40 }];
    const b = boxes(items, stackLabels(items, 60, 800));
    for (const x of b) {
      expect(x.top).toBeGreaterThanOrEqual(60);
      expect(x.bottom).toBeLessThanOrEqual(800);
    }
  });
});

describe('target angle next to the body', () => {
  it('comes only from a movement defined by an elevation alone, and is its end pose', () => {
    const byId = Object.fromEntries(MOVEMENTS.map((m) => [m.id, targetElevation(m)]));
    for (const m of MOVEMENTS) {
      const onlyElevation = Object.keys(m.allowed).length === 1 && 'elevation' in m.allowed;
      if (!onlyElevation) expect(byId[m.id]).toBeNull();
      else expect(byId[m.id]).toBe(Math.max(...m.frames.map((f) => f.elevation)));
    }
    // never past the movement's own allowed range
    for (const m of MOVEMENTS) {
      const deg = targetElevation(m);
      if (deg !== null) expect(deg).toBeLessThanOrEqual(m.allowed.elevation![1]);
    }
  });

  it('is shown with its own accessibility label', () => {
    const host = src('ui/SceneHost.tsx');
    expect(host).toContain("accessibilityLabel={t('movement.targetAngleLabel'");
    expect(host).toContain('testID="target-angle"');
  });
});

describe('scene layout and motion', () => {
  it('the sheet glides between phases over 520 ms', () => {
    expect(src('ui/GlassSheet.tsx')).toContain('export const PHASE_MS = 520;');
    expect(src('ui/GlassSheet.tsx')).toContain('Easing.inOut(Easing.cubic)');
  });

  it('the review line is an inline caption in the sheet header, and the layer toggle is in the top row, not under it', () => {
    const host = src('ui/SceneHost.tsx');
    expect(host).toContain('<RegionReviewNotice inline');
    expect(host).toContain('testID="layer-toggle"');
    // the toggle is no longer absolutely positioned on the 3D stage (where the top controls covered it)
    expect(host).not.toMatch(/layers:\s*\{\s*position:\s*'absolute'/);
  });

  it('the movement transition animates only a wrapper around the canvas, and the joints are held during it', () => {
    const host = src('ui/SceneHost.tsx');
    expect(host).toContain('testID="stage-wrapper"');
    expect(host).toContain('hold={transitioning}');
    expect(src('components/movement/MovementStage.tsx')).toContain('control.current.playing = false');
  });
});

describe('chat scrolling and the way home', () => {
  const host = src('ui/SceneHost.tsx');

  it('a reader who scrolled up stays there until they scroll back to the end (no timer pulls the list down)', () => {
    expect(host).toContain('userAway.current = true'); // set when the patient drags
    expect(host).toContain('const away = userAway.current && !nearEnd();');
    expect(host).not.toContain('Date.now() - lastDragAt.current < 6000'); // the old 6-second window
    expect(host).toContain('if (nearEnd()) { userAway.current = false; setPill(false); }'); // back at the end: following again
  });

  it("the doctor's message list follows a new message only from the bottom or on first show", () => {
    const parts = src('doctor/ChatParts.tsx');
    expect(parts).toContain('if (first || atBottom.current) ref.current?.scrollToEnd');
  });

  it('every step of the check has a Home button that asks before leaving', () => {
    expect(host).toContain('testID="home-button"');
    expect(host).toContain("router.replace('/home')");
    expect(host).toContain("t('live.leaveTitle')");
  });
});
