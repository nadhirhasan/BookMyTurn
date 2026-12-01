import { appFonts } from '@/fonts';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors, layout, palette, type } from '@/theme';
import { useReduceMotion, MotionPreferenceProvider } from '@/components/RouteMotion';
import { ToastProvider } from '@/components/kit';
import { SessionProvider } from '@/providers/SessionProvider';
import { GroomioProvider, useGroomio } from '@/providers/GroomioProvider';

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.action, background: colors.background, card: colors.background, text: colors.text, border: colors.border } };
const subscribe = () => () => { };
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function Loading({ label = 'Loading Groomio' }: { label?: string }) {
  return <View style={styles.loading}><ActivityIndicator color={colors.action} accessibilityLabel={label}/></View>;
}

function Routes({ reduced }: { reduced: boolean }) {
  const { mode } = useGroomio();
  if (mode === 'loading') return <Loading/>;
  if (mode === 'unconfigured') return <View style={styles.loading}><Text style={[type.body, { textAlign: 'center' }]}>Groomio is not connected to its database on this build. Add the Supabase URL and publishable key, then restart.</Text></View>;
  const inside = mode === 'guest' || mode === 'account';
  return <Stack screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'slide_from_right', animationDuration: 280, gestureEnabled: true, contentStyle: { backgroundColor: palette.bg } }}>
    <Stack.Protected guard={!inside}>
      <Stack.Screen name="welcome"/>
    </Stack.Protected>
    <Stack.Protected guard={inside}>
      <Stack.Screen name="(tabs)"/>
      <Stack.Screen name="salon/[slug]/index"/>
      <Stack.Screen name="salon/[slug]/join"/>
      <Stack.Screen name="salon/[slug]/appointment"/>
      <Stack.Screen name="style/[id]"/>
      <Stack.Screen name="notifications"/>
      <Stack.Screen name="appointments"/>
      <Stack.Screen name="scan"/>
      <Stack.Screen name="qr/[slug]"/>
    </Stack.Protected>
  </Stack>;
}

export default function RootLayout() {
  // Keep the server and hydration render identical; controls appear once handlers attach.
  const interactive = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const reduced = useReduceMotion();
  const [loaded, error] = useFonts(appFonts);
  if (!interactive || (!loaded && !error)) return <Loading/>;
  if (error) return <View style={styles.loading}><Text>Could not load the app fonts. Please restart Groomio.</Text></View>;
  return <SafeAreaProvider><MotionPreferenceProvider reduced={reduced}><ThemeProvider value={theme}><StatusBar style="dark"/>
    <SessionProvider><ToastProvider><GroomioProvider>
      <View style={styles.canvas}><View style={styles.app}><Routes reduced={reduced}/></View></View>
    </GroomioProvider></ToastProvider></SessionProvider>
  </ThemeProvider></MotionPreferenceProvider></SafeAreaProvider>;
}
const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: 24 },
  canvas: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center' },
  app: { flex: 1, width: '100%', maxWidth: layout.maxWidth, backgroundColor: colors.background, overflow: 'hidden' },
});
