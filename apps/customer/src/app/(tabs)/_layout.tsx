import { Tabs } from 'expo-router/js-tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/Icon';
import { useMotionPreference } from '@/components/RouteMotion';
import { isActive } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette } from '@/theme';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Home', icon: 'home' },
  { name: 'styles', label: 'Styles', icon: 'scissors' },
  { name: 'queue', label: 'My queue', icon: 'ticket' },
  { name: 'visits', label: 'Visits', icon: 'clock' },
  { name: 'profile', label: 'Profile', icon: 'user' },
];

type BarProps = { state: { index: number; routes: { key: string; name: string }[] }; navigation: { navigate: (name: string) => void; emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } } };

function CustomerNav({ state, navigation }: BarProps) {
  const insets = useSafeAreaInsets();
  const { ticket } = useGroomio();
  const ahead = ticket && isActive(ticket.status) ? ticket.ahead : null;
  return <View accessibilityRole="tablist" aria-label="Customer navigation" style={{ backgroundColor: palette.white, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 6, paddingHorizontal: 16, paddingBottom: 6 + insets.bottom }}>
    <View style={{ flexDirection: 'row', maxWidth: 480, width: '100%', alignSelf: 'center' }}>
      {state.routes.map((route, i) => {
        const tab = TABS.find(t => t.name === route.name);
        if (!tab) return null;
        const on = state.index === i;
        const color = on ? palette.teal : palette.steel;
        return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={ahead != null && tab.name === 'queue' ? `${tab.label}, ${ahead} ahead` : tab.label}
          onPress={() => { const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true }); if (!on && !e.defaultPrevented) navigation.navigate(route.name); }}
          style={{ flex: 1, alignItems: 'center', gap: 2, padding: 6, borderRadius: 12 }}>
          {on && <View style={{ position: 'absolute', top: -7, width: 26, height: 3, borderRadius: 3, backgroundColor: palette.teal }}/>}
          <Icon name={tab.icon} size="lg" color={color}/>
          <Text style={{ fontFamily: fonts.extrabold, fontSize: 11, lineHeight: 15, color }}>{tab.label}</Text>
          {tab.name === 'queue' && ahead != null && <View style={{ position: 'absolute', top: 2, left: '50%', marginLeft: 6, backgroundColor: palette.bad, borderRadius: 99, paddingHorizontal: 5 }}>
            <Text style={{ color: '#fff', fontFamily: fonts.extrabold, fontSize: 9, lineHeight: 15 }}>{ahead}</Text>
          </View>}
        </Pressable>;
      })}
    </View>
  </View>;
}

export default function TabLayout() {
  const reduced = useMotionPreference();
  return <Tabs tabBar={props => <CustomerNav {...(props as unknown as BarProps)}/>} screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'fade', transitionSpec: { animation: 'timing', config: { duration: 180 } } }}>
    {TABS.map(t => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }}/>)}
  </Tabs>;
}
