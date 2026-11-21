import * as fs from 'fs';
import * as path from 'path';

// useAnimatedStyle callbacks run on the UI thread (Reanimated worklets). A function they call must itself be a worklet ('worklet' directive),
// otherwise the phone shows "Tried to synchronously call a non-worklet function ... on the UI thread" (Jest cannot catch this: its Reanimated
// stand-in runs everything on the JS thread). This test reads the source and checks it.
const ALLOWED = new Set(['Math', 'interpolate', 'interpolateColor', 'clamp', 'Boolean', 'Number', 'String', 'min', 'max', 'abs']);
const dir = path.join(__dirname, '..', 'src');
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const files = walk(path.join(dir, 'chat')).concat(path.join(dir, 'ui', 'SceneHost.tsx'));

/** The text of every useAnimatedStyle(() => ...) callback in a file (balanced parentheses). */
function animatedStyleBodies(src: string): string[] {
  const out: string[] = [];
  let i = src.indexOf('useAnimatedStyle(');
  while (i !== -1) {
    let depth = 0;
    let j = i + 'useAnimatedStyle'.length;
    for (; j < src.length; j += 1) {
      if (src[j] === '(') depth += 1;
      else if (src[j] === ')') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    out.push(src.slice(i, j + 1));
    i = src.indexOf('useAnimatedStyle(', j);
  }
  return out;
}

describe('animated styles only call worklet functions', () => {
  it('finds animated styles to check', () => {
    expect(files.flatMap((f) => animatedStyleBodies(fs.readFileSync(f, 'utf8'))).length).toBeGreaterThan(5);
  });

  it('every function called inside a useAnimatedStyle callback is a worklet', () => {
    const problems: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const body of animatedStyleBodies(src)) {
        const inner = body.slice('useAnimatedStyle('.length);
        for (const m of inner.matchAll(/(?<![.\w$])([A-Za-z_]\w*)\(/g)) {
          const name = m[1];
          if (ALLOWED.has(name)) continue;
          const def = new RegExp(String.raw`function ${name}\([^)]*\)[^{]*\{\s*'worklet'`);
          if (!def.test(src)) problems.push(`${path.relative(dir, f)}: ${name}() is called in useAnimatedStyle but is not a 'worklet' function in this file`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('wordOpacity (the streaming text) is a worklet', () => {
    expect(fs.readFileSync(path.join(dir, 'chat', 'live', 'StreamingText.tsx'), 'utf8')).toMatch(/function wordOpacity\([^)]*\)[^{]*\{\s*'worklet'/);
  });
});
