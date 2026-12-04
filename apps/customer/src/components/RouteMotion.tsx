import { createContext, useContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { motion } from '@/theme';
const MotionPreference = createContext(true);
export function MotionPreferenceProvider({ reduced, children }: { reduced: boolean; children: ReactNode }) { return <MotionPreference value={reduced}>{children}</MotionPreference>; }
export function useMotionPreference() { return useContext(MotionPreference); }
export function useReduceMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => { let active = true; void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); }); const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced); return () => { active = false; sub.remove(); }; }, []);
  return reduced;
}
// The prototype's `.enter`: each newly shown screen fades in while rising 10px
// (0.35s, cubic-bezier(.2,.8,.2,1)). Navigators use no slide of their own, so this is the only
// movement, on every platform, as in the approved artifact.
const ENTER = Easing.bezier(0.2, 0.8, 0.2, 1);
export function useEnter(key?: unknown) {
  const reduced = useMotionPreference(), [progress] = useState(() => new Animated.Value(1));
  const run = useCallback(() => {
    if (reduced) { progress.setValue(1); return () => {}; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: motion.enter, easing: ENTER, useNativeDriver: Platform.OS !== 'web' });
    animation.start(); return () => animation.stop();
  }, [progress, reduced]);
  useEffect(() => { if (key !== undefined) return run(); }, [key, run]);
  return { run, style: { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] } };
}
export function RouteMotion({ children }: { children: ReactNode }) {
  const { run, style } = useEnter();
  useFocusEffect(run);
  return <Animated.View style={[{ flex: 1, minWidth: 0 }, style]}>{children}</Animated.View>;
}
