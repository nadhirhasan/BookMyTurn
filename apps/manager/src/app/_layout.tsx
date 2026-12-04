import { appFonts } from '@customer/fonts';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MotionPreferenceProvider, useReduceMotion } from '@customer/components/RouteMotion';
import { ToastProvider } from '@customer/components/kit';
import { BusinessProvider, useBusiness } from '@/providers/BusinessProvider';
import { SessionProvider } from '@/providers/SessionProvider';
import { colors, palette, type } from '@/theme';

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.action, background: colors.background, card: colors.background, text: colors.text, border: colors.border } };
const subscribe = () => () => { };
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function Loading() {
  return <View style={styles.center}><ActivityIndicator color={colors.action} accessibilityLabel="Loading Groomio Business"/></View>;
}

function Routes() {
  const { mode } = useBusiness();
  if (mode === 'loading') return <Loading/>;
  if (mode === 'unconfigured') return <View style={styles.center}><Text style={[type.body, { textAlign: 'center' }]}>Groomio Business is not connected to its database on this build. Add the Supabase URL and publishable key, then restart.</Text></View>;
  return <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: palette.bg } }}>
    <Stack.Protected guard={mode === 'signin'}><Stack.Screen name="sign-in"/></Stack.Protected>
    <Stack.Protected guard={mode === 'notstaff' || mode === 'error'}><Stack.Screen name="not-staff"/></Stack.Protected>
    {/* Listed after sign-in and not-staff, so those stay the screens each mode opens on. */}
    <Stack.Protected guard={mode === 'signin' || mode === 'notstaff' || mode === 'register'}><Stack.Screen name="register"/></Stack.Protected>
    <Stack.Protected guard={mode === 'inside'}><Stack.Screen name="index"/></Stack.Protected>
  </Stack>;
}

export default function RootLayout() {
  // Keep the server and hydration render identical; controls appear once handlers attach.
  const interactive = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const reduced = useReduceMotion();
  const [loaded, error] = useFonts(appFonts);
  if (!interactive || (!loaded && !error)) return <Loading/>;
  return <SafeAreaProvider><MotionPreferenceProvider reduced={reduced}><ThemeProvider value={theme}><StatusBar style="dark"/>
    <SessionProvider><ToastProvider bottomOffset={24}><BusinessProvider>
      <View style={styles.canvas}><View style={styles.app}><Routes/></View></View>
    </BusinessProvider></ToastProvider></SessionProvider>
  </ThemeProvider></MotionPreferenceProvider></SafeAreaProvider>;
}
const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: 24 },
  canvas: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center' },
  // The Business app is used on phones and on the salon's counter tablet, so it allows a wider frame.
  app: { flex: 1, width: '100%', maxWidth: 820, backgroundColor: colors.background, overflow: 'hidden' },
});
