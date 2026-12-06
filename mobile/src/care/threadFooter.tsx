import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { create } from 'zustand';

/** The message box of an open thread, handed to the page so it sits pinned at the bottom like a normal chat app. */
const useFooter = create<{ node: ReactNode; hosted: boolean }>(() => ({ node: null, hosted: false }));

/**
 * Put `node` where the page's PinnedFooter is. When the page has no PinnedFooter (a thread shown on its own), the node is drawn
 * in place instead. Use it as `<PinnedBox>{node}</PinnedBox>`.
 */
export function PinnedBox({ children }: { children: ReactNode }) {
  const hosted = useFooter((s) => s.hosted);
  useEffect(() => { if (hosted) useFooter.setState({ node: children }); });
  useEffect(() => () => useFooter.setState({ node: null }), []);
  return hosted ? null : <>{children}</>;
}

/** Rendered by the page as its `footer`. Renders nothing while no thread is open. It alone re-renders when the box changes. */
export function PinnedFooter() {
  const node = useFooter((s) => s.node);
  useEffect(() => { useFooter.setState({ hosted: true }); return () => useFooter.setState({ hosted: false, node: null }); }, []);
  return node ? <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 100 }}>{node}</View> : null;
}
