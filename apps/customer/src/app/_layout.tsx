import { appFonts } from '@/fonts';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors, layout } from '@/theme';
import { useReduceMotion, MotionPreferenceProvider } from '@/components/RouteMotion';
import { SessionProvider } from '@/providers/SessionProvider';
import { CustomerProvider } from '@/providers/CustomerProvider';
const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.action, background: colors.background, card: colors.background, text: colors.text, border: colors.border } };
const subscribe = () => () => { };
const clientSnapshot = () => true;
const serverSnapshot = () => false;
export default function RootLayout() {
  // Keep the server and hydration render identical. Do not expose controls
  // before their client handlers are attached on a cold browser load.
  const interactive = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const reduced = useReduceMotion();
  const [loaded, error] = useFonts(appFonts);
  if (!interactive || (!loaded && !error))
    return <View style={styles.loading}><ActivityIndicator color={colors.action} accessibilityLabel="Loading Groomio"/></View>;
  if (error)
    return <View style={styles.loading}><Text>Could not load the app fonts. Please restart Groomio.</Text></View>;
  return <SafeAreaProvider><MotionPreferenceProvider reduced={reduced}><ThemeProvider value={theme}><StatusBar style="dark"/>
  <SessionProvider><CustomerProvider><View style={styles.canvas}><View style={styles.app}><Stack screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'slide_from_right', animationDuration: 280, gestureEnabled: true, contentStyle: { backgroundColor: colors.background } }}><Stack.Screen name="salon/[id]/join" options={{presentation:'formSheet',sheetAllowedDetents:[0.85,1],sheetGrabberVisible:true,sheetCornerRadius:24}}/></Stack></View></View></CustomerProvider></SessionProvider>
 </ThemeProvider></MotionPreferenceProvider></SafeAreaProvider>;
}
const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: 24 },
  canvas: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center' },
  app: { flex: 1, width: '100%', maxWidth: layout.maxWidth, backgroundColor: colors.background },
});
