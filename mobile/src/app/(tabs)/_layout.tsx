import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { savedOnThisPhone } from '../../care/phoneAssessment';
import { anyNewReply, useReplyPolling, useReplyWatch } from '../../care/replyWatch';
import { DEMO_ACCOUNTS } from '../../server/defaults';
import { useRoleApi } from '../../server/roleAccess';
import { useT } from '../../store/settings';
import { GlassNav } from '../../ui/GlassNav';
import type { NavItem } from '../../ui/GlassNav';

const ICONS: Record<string, { icon: NavItem['icon']; active: NavItem['icon']; label: 'tabs.home' | 'tabs.myCare' | 'tabs.exercises' | 'tabs.profile' }> = {
  home: { icon: 'home-outline', active: 'home', label: 'tabs.home' },
  'my-care': { icon: 'medkit-outline', active: 'medkit', label: 'tabs.myCare' },
  exercises: { icon: 'clipboard-outline', active: 'clipboard', label: 'tabs.exercises' },
  profile: { icon: 'person-outline', active: 'person', label: 'tabs.profile' },
};

/** Solid docked bottom bar (shared component): plain icons with labels, the selected tab in the accent colour. */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useT();
  // a doctor reply the patient has not opened yet marks the My Care tab (polled while the tabs are shown; patients only)
  const access = useRoleApi('patient');
  useReplyPolling(access?.api ?? null, access?.identity.id === DEMO_ACCOUNTS.patient ? savedOnThisPhone : undefined);
  const newReply = useReplyWatch(anyNewReply);
  const items: NavItem[] = state.routes.map((route, i) => {
    const meta = ICONS[route.name];
    return {
      key: route.key,
      label: t(meta.label),
      icon: meta.icon,
      activeIcon: meta.active,
      active: state.index === i,
      badge: route.name === 'my-care' && newReply ? t('care.newReply') : null,
      onPress: () => {
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (state.index !== i && !event.defaultPrevented) navigateToTab(route.key);
      },
    };
  });
  return <GlassNav items={items} />;
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: 'transparent' } }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="my-care" />
      <Tabs.Screen name="exercises" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
