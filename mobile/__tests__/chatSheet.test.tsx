import * as fs from 'fs';
import * as path from 'path';
import { act, create } from 'react-test-renderer';
import { ChatProgress } from '../src/chat/ChatProgress';
import { ChatSheet } from '../src/chat/ChatSheet';
import { basicsFixture, movementFixture, narrowingFixture, redFlagFixture } from '../src/chat/fixtures/chatFixtures';
import type { AnswerEvent, ChatMessage } from '../src/chat/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Tree = ReturnType<typeof create>;
const render = (el: React.ReactElement): Tree => {
  let tree!: Tree;
  act(() => {
    tree = create(el);
  });
  return tree;
};
const json = (t: Tree) => JSON.stringify(t.toJSON());
const labels = (t: Tree) => t.root.findAll((n) => (n.type as unknown) === 'Pressable').map((b) => b.props.accessibilityLabel as string);

const history: ChatMessage[] = [
  { id: 'h1', role: 'assistant', text: 'Earlier question one', label: 'draft, awaiting clinician review' },
  { id: 'h2', role: 'user', text: 'Earlier answer one' },
];

describe('ChatSheet', () => {
  it('full state: shows the history, the current question and its chips', () => {
    const tree = render(<ChatSheet messages={history} question={narrowingFixture} onAnswer={() => undefined} reduceMotion />);
    expect(json(tree)).toContain('Earlier question one');
    expect(json(tree)).toContain(narrowingFixture.text);
    expect(labels(tree)).toEqual(expect.arrayContaining(['Yes', 'No', 'Not sure', 'Skip']));
  });

  it('compact state: only the current question and options plus the earlier-answers handle; history opens on tap', () => {
    const tree = render(<ChatSheet compact messages={history} question={narrowingFixture} onAnswer={() => undefined} reduceMotion />);
    expect(json(tree)).toContain(narrowingFixture.text);
    expect(json(tree)).not.toContain('Earlier question one');
    expect(labels(tree)).toContain('Earlier answers');
    const handle = tree.root.findAll((n) => n.props.accessibilityLabel === 'Earlier answers')[0];
    expect(handle.props.accessibilityState).toEqual({ expanded: false });
    act(() => handle.props.onPress());
    expect(json(tree)).toContain('Earlier question one');
    expect(labels(tree)).toContain('Hide earlier answers');
  });

  it('compact state without history has no handle', () => {
    const tree = render(<ChatSheet compact messages={[]} question={narrowingFixture} onAnswer={() => undefined} reduceMotion />);
    expect(labels(tree)).not.toContain('Earlier answers');
  });

  it('"See the body" shows only when needs_body is true and calls the host', () => {
    let calls = 0;
    const withBody = render(<ChatSheet messages={[]} question={narrowingFixture} onAnswer={() => undefined} onSeeBody={() => (calls += 1)} reduceMotion />);
    expect(labels(withBody)).toContain('See the body');
    act(() => withBody.root.findAll((n) => n.props.accessibilityLabel === 'See the body')[0].props.onPress());
    expect(calls).toBe(1);
    const noBody = render(<ChatSheet messages={[]} question={basicsFixture} onAnswer={() => undefined} onSeeBody={() => undefined} reduceMotion />);
    expect(labels(noBody)).not.toContain('See the body');
  });

  it('a movement question is preceded by the safety note, without a separate placeholder tag; other types have no note', () => {
    const move = render(<ChatSheet messages={[]} question={movementFixture} onAnswer={() => undefined} reduceMotion />);
    expect(json(move)).toContain('Stop if the pain is sharp or you feel numbness or tingling.');
    expect(json(move)).not.toContain('PLACEHOLDER text, awaiting clinician review');
    const other = render(<ChatSheet messages={[]} question={narrowingFixture} onAnswer={() => undefined} reduceMotion />);
    expect(json(other)).not.toContain('numbness');
  });

  it('red-flag question: no Skip button, the draft label is visible, the answer is reported once', () => {
    const events: AnswerEvent[] = [];
    const tree = render(<ChatSheet messages={[]} question={redFlagFixture} onAnswer={(e) => events.push(e)} reduceMotion />);
    expect(labels(tree)).not.toContain('Skip');
    expect(json(tree)).toContain('draft, awaiting clinician review');
    const yes = tree.root.findAll((n) => n.props.accessibilityLabel === 'Yes' && (n.type as unknown) === 'Pressable')[0];
    act(() => yes.props.onPress());
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ source: 'chip', optionId: 'yes' });
  });

  it('shows the typing dots first and the chips cannot be tapped until the question appears', () => {
    jest.useFakeTimers();
    try {
      const events: AnswerEvent[] = [];
      const tree = render(<ChatSheet messages={[]} question={narrowingFixture} onAnswer={(e) => events.push(e)} reduceMotion={false} />);
      expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'ShifaKinetix is typing').length).toBeGreaterThan(0);
      expect(json(tree)).not.toContain(narrowingFixture.text);
      const chip = tree.root.findAll((n) => n.props.accessibilityLabel === 'Yes' && (n.type as unknown) === 'Pressable')[0];
      expect(chip.props.disabled).toBe(true);
      act(() => chip.props.onPress());
      expect(events).toHaveLength(0);
      act(() => {
        jest.advanceTimersByTime(700);
      });
      expect(json(tree)).toContain(narrowingFixture.text);
      expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Yes' && (n.type as unknown) === 'Pressable')[0].props.disabled).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('immediate (verdict / escalation) skips the typing dots', () => {
    const tree = render(<ChatSheet immediate messages={[]} question={redFlagFixture} onAnswer={() => undefined} reduceMotion={false} />);
    expect(json(tree)).toContain(redFlagFixture.text);
  });

  it('a red-flag hit replaces the chips by the escalation prompt (SOS + Talk to a doctor)', () => {
    const tree = render(
      <ChatSheet
        messages={[]}
        question={redFlagFixture}
        onAnswer={() => undefined}
        reduceMotion
        pendingMatch={{ rawText: 'crushing chest pain', result: { optionId: null, confidence: 0.9, needsConfirm: false, redFlagHit: true } }}
      />,
    );
    expect(labels(tree)).toEqual(['Call 1122', 'Talk to a doctor now']);
    expect(json(tree)).toContain('Please see a doctor now');
  });

  it('no question (a verdict is showing): no chips', () => {
    const tree = render(<ChatSheet messages={history} question={null} onAnswer={() => undefined} reduceMotion />);
    expect(labels(tree)).toEqual([]);
  });
});

describe('ChatProgress', () => {
  it('is a progress bar with a clamped value', () => {
    const tree = render(<ChatProgress value={1.7} label="Safety check · 2 of 5" reduceMotion />);
    const bar = tree.root.findAll((n) => n.props.accessibilityRole === 'progressbar')[0];
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 100 });
    expect(JSON.stringify(tree.toJSON())).toContain('Safety check · 2 of 5');
  });

  it('only a transform is animated (scaleX)', () => {
    const tree = render(<ChatProgress value={0.4} reduceMotion />);
    const fills = tree.root.findAll((n) => Array.isArray(n.props.style) && n.props.style.some((s: { transform?: unknown }) => s?.transform));
    const style = fills[0].props.style.find((s: { transform?: unknown }) => s?.transform);
    expect(style).toEqual({ transform: [{ scaleX: 0.4 }] });
  });
});

describe('chat source boundaries', () => {
  const dir = path.join(__dirname, '..', 'src', 'chat');
  const files = fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');

  it('has chat source files to check', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('defines no colours of its own: no hex or rgb literals outside the colour helper', () => {
    for (const f of files.filter((x) => !/color\.ts$/.test(x))) {
      const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(`${f}: ${/#[0-9a-fA-F]{3,8}\b|rgba?\(/.exec(code)?.[0] ?? 'none'}`).toBe(`${f}: none`);
    }
  });

  it('does not use the gate evaluator or the shared files (types and answer builders from questions/ only)', () => {
    for (const f of files.filter((x) => !x.startsWith('fixtures'))) {
      const src = read(f);
      expect(src).not.toMatch(/from '\.\.\/gate\//);
      expect(src).not.toMatch(/shared\//);
    }
  });

  it('animates only transform and opacity (no animated width/height/colour)', () => {
    for (const f of files.filter((x) => /\.tsx$/.test(x))) {
      const src = read(f);
      const styles = [...src.matchAll(/useAnimatedStyle\(\(\) => \(\{([\s\S]*?)\}\)\);/g)].map((m) => m[1]);
      for (const s of styles) expect(s).not.toMatch(/\b(width|height|backgroundColor|color|top|left|margin\w*|padding\w*):/);
    }
  });

  it('does not use animated blur', () => {
    for (const f of files) expect(read(f)).not.toMatch(/BlurView|expo-blur/);
  });
});
