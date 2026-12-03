import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useT } from '../../../store/settings';
import { GlassNav } from '../../../ui/GlassNav';
import type { NavItem } from '../../../ui/GlassNav';
import type { TKey } from '../../../i18n';

const TABS: Record<string, { icon: NavItem['icon']; active: NavItem['icon']; label: TKey }> = {
  index: { icon: 'home-outline', active: 'home', label: 'tabs.home' },
  cases: { icon: 'folder-open-outline', active: 'folder-open', label: 'doctorUi.tabCases' },
  threads: { icon: 'chatbubbles-outline', active: 'chatbubbles', label: 'doctorUi.tabMessages' },
  audit: { icon: 'document-text-outline', active: 'document-text', label: 'doctorUi.tabAudit' },
  profile: { icon: 'person-outline', active: 'person', label: 'tabs.profile' },
};

/** The patient's floating bottom bar (the same component), with the doctor's five tabs. */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useT();
  const items: NavItem[] = state.routes.map((route, i) => {
    const meta = TABS[route.name];
    return {
      key: route.key, label: t(meta.label), icon: meta.icon, activeIcon: meta.active, active: state.index === i,
      onPress: () => {
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (state.index !== i && !event.defaultPrevented) navigateToTab(route.key);
      },
    };
  });
  return <GlassNav items={items} />;
}

export default function DoctorTabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: 'transparent' } }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="cases" />
      <Tabs.Screen name="threads" />
      <Tabs.Screen name="audit" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
