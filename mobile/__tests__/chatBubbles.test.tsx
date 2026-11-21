import { act, create } from 'react-test-renderer';
import { MessageBubble } from '../src/chat/MessageBubble';
import { TypingIndicator } from '../src/chat/TypingIndicator';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const render = (el: React.ReactElement) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(el);
  });
  return tree;
};
const texts = (tree: ReturnType<typeof create>) => JSON.stringify(tree.toJSON());

describe('MessageBubble', () => {
  it('assistant bubble shows the text and the review label, with a screen-reader label', () => {
    const tree = render(<MessageBubble role="assistant" text="When did it start?" label="draft, awaiting clinician review" reduceMotion />);
    expect(texts(tree)).toContain('When did it start?');
    expect(texts(tree)).toContain('draft, awaiting clinician review');
    const bubble = tree.root.findAll((n) => n.props.accessibilityLabel?.includes('When did it start?'))[0];
    expect(bubble.props.accessibilityLabel).toBe('ShifaKinetix says: When did it start?');
  });

  it('user bubble is right-aligned and labelled as the patient', () => {
    const tree = render(<MessageBubble role="user" text="Yesterday" animate={false} reduceMotion />);
    const row = tree.root.findAll((n) => Array.isArray(n.props.style) && n.props.style.some((s: { justifyContent?: string }) => s?.justifyContent === 'flex-end'));
    expect(row.length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'You said: Yesterday').length).toBeGreaterThan(0);
  });

  it('with reduce motion the message is fully visible at once (no slide)', () => {
    const tree = render(<MessageBubble role="assistant" text="Hello" reduceMotion />);
    const animated = tree.root.findAll((n) => Array.isArray(n.props.style) && n.props.style.some((s: { opacity?: number }) => s?.opacity !== undefined))[0];
    const style = animated.props.style.find((s: { opacity?: number }) => s?.opacity !== undefined);
    expect(style.opacity).toBe(1);
    expect(style.transform[0].translateY).toBe(0);
  });
});

describe('TypingIndicator', () => {
  it('has three dots and a polite live-region label', () => {
    const tree = render(<TypingIndicator reduceMotion />);
    const box = tree.root.findAll((n) => n.props.accessibilityLiveRegion === 'polite')[0];
    expect(box.props.accessibilityLabel).toBe('ShifaKinetix is typing');
    expect(tree.root.findAllByType('Animated.View' as never)).toHaveLength(3);
  });

  it('is static (no pulse) with reduce motion', () => {
    const tree = render(<TypingIndicator reduceMotion />);
    const dots = tree.root.findAllByType('Animated.View' as never);
    for (const d of dots) {
      const s = d.props.style.find((x: { opacity?: number }) => x?.opacity !== undefined);
      expect(s.opacity).toBe(0.7);
      expect(s.transform[0].scale).toBe(1);
    }
  });
});
