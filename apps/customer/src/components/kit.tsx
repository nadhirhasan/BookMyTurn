// Groomio component kit shared by the Customer and Business apps.
// Each piece mirrors the approved prototype's CSS (sizes, radii, borders, weights and feedback).
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { X, type LucideIcon } from 'lucide-react-native';
import { Icon as Glyph, type IconName } from './Icon';
import { PressableMotion } from './PressableMotion';
import { useMotionPreference } from './RouteMotion';
import { colors, fonts, layout, motion, palette, shadows, type } from '@/theme';

type Tone = 'teal' | 'ok' | 'warn' | 'bad' | 'grey' | 'sim';
const toneColors: Record<Tone, { bg: string; fg: string; dot: string }> = {
  teal: { bg: palette.tealLight, fg: palette.tealDark, dot: palette.ok },
  ok: { bg: palette.okSoft, fg: palette.okInk, dot: palette.ok },
  warn: { bg: palette.warnSoft, fg: palette.warn, dot: palette.warnDot },
  bad: { bg: palette.badSoft, fg: palette.badInk, dot: palette.bad },
  grey: { bg: palette.grey, fg: palette.steel, dot: palette.steelLight },
  sim: { bg: palette.simSoft, fg: palette.simInk, dot: palette.warnDot },
};

/** Linear gradient fill behind its children (used by hero, token and turn banners). */
export function Gradient({ from, to, angle = 135, stop = 1, radius = 0, style, children }: { from: string; to: string; angle?: number; stop?: number; radius?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const rad = ((angle - 90) * Math.PI) / 180;
  const x = Math.cos(rad) / 2, y = Math.sin(rad) / 2;
  return <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%"><Defs><LinearGradient id={id} x1={0.5 - x} y1={0.5 - y} x2={0.5 + x} y2={0.5 + y}><Stop offset="0" stopColor={from}/><Stop offset={String(stop)} stopColor={to}/></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${id})`}/></Svg>
    {children}
  </View>;
}

export type ButtonVariant = 'primary' | 'ghost' | 'soft' | 'danger';
export function Btn({ label, onPress, variant = 'primary', size = 'md', block = false, icon: Icon, glyph, disabled = false, loading = false, accessibilityLabel, style, testID }: {
  label: string; onPress: () => void; variant?: ButtonVariant; size?: 'md' | 'sm' | 'lg'; block?: boolean; icon?: LucideIcon; glyph?: IconName; disabled?: boolean; loading?: boolean; accessibilityLabel?: string; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const fg = variant === 'primary' ? colors.onAction : variant === 'danger' ? palette.badInk : palette.tealDark;
  const sm = size === 'sm';
  return <PressableMotion testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ busy: loading }} disabled={disabled || loading} onPress={onPress}
    style={[k.btn, sm && k.btnSm, size === 'lg' && k.btnLg, block && { alignSelf: 'stretch' }, variant === 'ghost' && k.btnGhost, variant === 'soft' && { backgroundColor: palette.tealLight }, variant === 'danger' && { backgroundColor: palette.badSoft }, style]}>
    {loading ? <ActivityIndicator size="small" color={fg} accessible={false}/> : glyph ? <Glyph name={glyph} size={sm ? 'sm' : 'md'} color={fg}/> : Icon ? <Icon size={sm ? 14 : 18} color={fg} strokeWidth={1.8}/> : null}
    <Text numberOfLines={2} style={[type.button, sm && { fontSize: 12 }, { color: fg, textAlign: 'center', flexShrink: 1 }]}>{label}</Text>
  </PressableMotion>;
}

export function Card({ children, flat = false, onPress, style, accessibilityLabel, testID }: { children: ReactNode; flat?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; testID?: string }) {
  const base = [k.card, !flat && { boxShadow: shadows.card }, style];
  if (!onPress) return <View testID={testID} style={base}>{children}</View>;
  return <PressableMotion testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={base}>{children}</PressableMotion>;
}

export function Pill({ label, tone = 'teal', dot = false, style, textStyle }: { label: string; tone?: Tone; dot?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  const t = toneColors[tone];
  return <View style={[k.pill, { backgroundColor: t.bg }, style]}>{dot && <Dot tone={tone}/>}<Text numberOfLines={1} style={[type.pill, { color: t.fg }, textStyle]}>{label}</Text></View>;
}
export function Dot({ tone = 'ok', size = 8, style }: { tone?: Tone; size?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: toneColors[tone].dot }, style]}/>;
}

export function Chip({ label, on = false, onPress, accessibilityLabel, disabled = false }: { label: string; on?: boolean; onPress: () => void; accessibilityLabel?: string; disabled?: boolean }) {
  return <PressableMotion accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ selected: on }} disabled={disabled} onPress={onPress} style={[k.chip, on && k.chipOn]}>
    <Text numberOfLines={1} style={[k.chipText, { color: on ? colors.onAction : palette.steel }]}>{label}</Text>
  </PressableMotion>;
}
export function ChipRow({ children, wrap = false }: { children: ReactNode; wrap?: boolean }) {
  return wrap ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{children}</ScrollView>;
}

/** Segmented control (`.seg`): equal-width options on a tinted track. */
export function Seg<T extends string>({ options, value, onChange, style }: { options: { value: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; style?: StyleProp<ViewStyle> }) {
  return <View accessibilityRole="tablist" style={[k.seg, style]}>{options.map(o => { const on = o.value === value; return <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={o.label} onPress={() => onChange(o.value)} style={[k.segBtn, on && k.segOn]}>
    {o.icon && <o.icon size={14} color={on ? colors.onAction : palette.steel} strokeWidth={1.8}/>}
    <Text numberOfLines={1} style={[k.segText, { color: on ? colors.onAction : palette.steel }]}>{o.label}</Text>
  </Pressable>; })}</View>;
}

export function Eyebrow({ children, color, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.eyebrow, color ? { color } : null, style]}>{children}</Text>;
}

export function Field({ label, error, hint, style, inputStyle, optional = false, ...input }: TextInputProps & { label: string; error?: string | null; hint?: string; optional?: boolean; style?: StyleProp<ViewStyle>; inputStyle?: StyleProp<TextStyle> }) {
  const [focused, setFocused] = useState(false);
  return <View style={[{ gap: 5 }, style]}>
    <Text style={type.fieldLabel}>{label}{optional && <Text style={[type.caption, { fontFamily: fonts.medium }]}> (optional)</Text>}</Text>
    <TextInput accessibilityLabel={label} aria-invalid={!!error} placeholderTextColor={palette.text2} {...input}
      onFocus={e => { setFocused(true); input.onFocus?.(e); }} onBlur={e => { setFocused(false); input.onBlur?.(e); }}
      style={[k.input, focused && k.inputFocus, !!error && k.inputError, input.multiline && { minHeight: 64, textAlignVertical: 'top' }, inputStyle]}/>
    {error ? <Text accessibilityRole="alert" style={[type.caption, { color: palette.badInk }]}>{error}</Text> : hint ? <Text style={type.caption}>{hint}</Text> : null}
  </View>;
}

/** Amber prototype/notice strip (`.demo-note`). */
export function Note({ children, icon: Icon, glyph, style }: { children: ReactNode; icon?: LucideIcon; glyph?: IconName; style?: StyleProp<ViewStyle> }) {
  return <View style={[k.note, style]}>{glyph ? <Glyph name={glyph} size="sm" color={palette.noteInk}/> : Icon && <Icon size={14} color={palette.noteInk} strokeWidth={1.8}/>}<Text style={[type.small, { color: palette.noteInk, flex: 1 }]}>{children}</Text></View>;
}

export function ProgressBar({ value, track = palette.tealLight, fill, height = 8, style }: { value: number; track?: string; fill?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useMotionPreference();
  const [width] = useState(() => new Animated.Value(0));
  const pct = Math.max(0, Math.min(100, value));
  useEffect(() => { const a = Animated.timing(width, { toValue: pct, duration: reduced ? 0 : 800, easing: Easing.out(Easing.ease), useNativeDriver: false }); a.start(); return () => a.stop(); }, [pct, reduced, width]);
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={[{ height, borderRadius: 99, backgroundColor: track, overflow: 'hidden' }, style]}>
    <Animated.View style={{ height: '100%', borderRadius: 99, overflow: 'hidden', width: width.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }}>
      {fill ? <View style={{ flex: 1, backgroundColor: fill }}/> : <Gradient from={palette.teal} to={palette.tealBright} angle={90} style={{ flex: 1 }}/>}
    </Animated.View>
  </View>;
}

export function Toggle({ on, onChange, accessibilityLabel, disabled = false }: { on: boolean; onChange: (v: boolean) => void; accessibilityLabel: string; disabled?: boolean }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={() => onChange(!on)} style={[k.sw, on && { backgroundColor: palette.teal }, disabled && { opacity: 0.45 }]}>
    <View style={[k.swKnob, { left: on ? 21 : 3 }]}/>
  </Pressable>;
}

export function Skeleton({ height = 16, width = '100%', radius = 14, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useMotionPreference();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => { if (reduced) return; const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: true })])); loop.start(); return () => loop.stop(); }, [pulse, reduced]);
  return <Animated.View aria-hidden style={[{ height, width, borderRadius: radius, backgroundColor: palette.skeleton, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }, style]}/>;
}

export function Avatar({ name, size = 48, color = palette.steel, uri, status, letters = 2 }: { name: string; size?: number; color?: string; uri?: string | null; status?: 'available' | 'break' | 'off' | null; letters?: 1 | 2 }) {
  const initials = name.trim().split(/\s+/).map(w => w[0] ?? '').slice(0, letters).join('').toUpperCase() || '?';
  return <View style={{ width: size, height: size }}>
    {uri ? <Image source={{ uri }} accessibilityLabel={`${name} photo`} style={{ width: size, height: size, borderRadius: size / 2 }}/>
      : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: size * 0.31, color: colors.onAction }}>{initials}</Text></View>}
    {status && <Dot tone={status === 'available' ? 'ok' : status === 'break' ? 'warn' : 'grey'} size={12} style={{ position: 'absolute', right: 0, bottom: 0, borderWidth: 2, borderColor: palette.white }}/>}
  </View>;
}
/** Stable avatar colour per position, as in the prototype (`hsl(i*47+170, 35%, 42%)`). */
export const avatarColor = (i: number) => `hsl(${(i * 47 + 170) % 360}, 35%, 42%)`;

export function BrandMark({ size = 30 }: { size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' }}>
    <Image source={require('../../assets/brand/mark-white.png')} accessibilityIgnoresInvertColors style={{ width: size * 0.7, height: size * 0.7 }} resizeMode="contain"/>
  </View>;
}
export function Wordmark({ width = 220 }: { width?: number }) {
  return <Image source={require('../../assets/brand/wordmark.png')} accessibilityLabel="Groomio. Convenience Redefined." style={{ width, height: width * 0.71 }} resizeMode="contain"/>;
}

/** Bottom sheet (`.ov` + `.sheet`): the overlay fades in (0.25s) while the sheet rises 40px and
 * fades in (0.32s, cubic-bezier(.2,.8,.2,1)); closing reverses in 0.2s, as in the prototype. It rises
 * with the keyboard on iOS (Android resizes the window), stays below the status bar, and scrolls its
 * body so the focused field is never hidden. */
export function Sheet({ visible, title, onClose, children, footer }: { visible: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useMotionPreference();
  const [shown, setShown] = useState(visible);
  const [fade] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(0));
  if (visible && !shown) setShown(true);
  useEffect(() => {
    const native = Platform.OS !== 'web';
    if (visible) {
      fade.setValue(0); rise.setValue(0);
      const a = Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: reduced ? 0 : 250, easing: Easing.linear, useNativeDriver: native }),
        Animated.timing(rise, { toValue: 1, duration: reduced ? 0 : motion.sheet, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: native }),
      ]);
      a.start(); return () => a.stop();
    }
    const a = Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: reduced ? 0 : 200, useNativeDriver: native }),
      Animated.timing(rise, { toValue: 0.25, duration: reduced ? 0 : 200, useNativeDriver: native }),
    ]);
    a.start(({ finished }) => { if (finished) setShown(false); });
    return () => a.stop();
  }, [visible, reduced, fade, rise]);
  if (!shown && !visible) return null;
  return <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Animated.View style={[k.overlay, { opacity: fade }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}/>
        <Animated.View style={[k.sheet, { paddingBottom: 20 + insets.bottom, maxHeight: Math.max(240, Math.min(height * 0.92, height - insets.top - 12)),
          opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}><Text accessibilityRole="header" style={[type.section, { flex: 1 }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={k.x}><X size={18} color={palette.steel}/></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>{children}</ScrollView>
          {footer && <View style={{ marginTop: 14, gap: 8 }}>{footer}</View>}
        </Animated.View>
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>;
}

type ToastTone = 'info' | 'good' | 'alert';
type ToastItem = { id: number; text: string; tone: ToastTone };
const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => {});
export function useToast() { return useContext(ToastContext); }
/** Toast stack (`.toast-box`) sitting above the bottom navigation. */
export function ToastProvider({ children, bottomOffset = 86 }: { children: ReactNode; bottomOffset?: number }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(0);
  const insets = useSafeAreaInsets();
  const show = useCallback((text: string, tone: ToastTone = 'info') => {
    const id = ++next.current;
    setItems(list => [...list.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems(list => list.filter(t => t.id !== id)), 3200);
  }, []);
  return <ToastContext value={show}>{children}
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={[k.toastBox, { bottom: bottomOffset + insets.bottom }]}>
      {items.map(t => <View key={t.id} style={[k.toast, { backgroundColor: t.tone === 'good' ? palette.tealDark : t.tone === 'alert' ? '#1F6F5F' : palette.text }]}><Text style={{ flexShrink: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.onAction }}>{t.text}</Text></View>)}
    </View>
  </ToastContext>;
}

export const kit = StyleSheet.create({
  stack: { gap: 14 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, between: { justifyContent: 'space-between' }, grow: { flex: 1, minWidth: 0 },
});
const k = StyleSheet.create({
  btn: { minHeight: 44, borderRadius: layout.radius.button, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: palette.teal, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSm: { minHeight: 34, paddingHorizontal: 11, paddingVertical: 7, borderRadius: layout.radius.small, gap: 6 },
  btnLg: { minHeight: 50, paddingVertical: 14 },
  btnGhost: { backgroundColor: palette.white, borderWidth: 1.5, borderColor: palette.teal },
  card: { backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: layout.radius.card, padding: 16 },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, maxWidth: '100%', flexShrink: 1 },
  chip: { minHeight: 34, borderWidth: 1.5, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 6, justifyContent: 'center' },
  chipOn: { backgroundColor: palette.teal, borderColor: palette.teal },
  chipText: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17 },
  seg: { flexDirection: 'row', backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 12, padding: 3, gap: 2 },
  segBtn: { flex: 1, minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  segOn: { backgroundColor: palette.teal, boxShadow: shadows.seg },
  segText: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17 },
  input: { minHeight: 46, borderWidth: 1.5, borderColor: palette.line, backgroundColor: palette.white, borderRadius: layout.radius.input, paddingHorizontal: 13, paddingVertical: 11, fontFamily: fonts.medium, fontSize: 14, color: palette.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  inputFocus: { borderColor: palette.teal, boxShadow: '0 0 0 3px rgba(6,148,148,0.15)' },
  inputError: { borderColor: palette.bad, backgroundColor: palette.badSoft },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: palette.noteSoft, borderWidth: 1, borderColor: palette.noteBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  sw: { width: 42, height: 24, borderRadius: 99, backgroundColor: palette.steelLight, justifyContent: 'center' },
  swKnob: { position: 'absolute', top: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: palette.white, boxShadow: '0 1px 3px rgba(0,0,0,0.2)' },
  overlay: { flex: 1, backgroundColor: palette.overlay, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: palette.white, borderTopLeftRadius: layout.radius.sheet, borderTopRightRadius: layout.radius.sheet, padding: 20 },
  x: { width: 32, height: 32, borderRadius: 10, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' },
  toastBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 8, paddingHorizontal: 16, zIndex: 90 },
  toast: { maxWidth: 420, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 11, boxShadow: shadows.toast },
});
