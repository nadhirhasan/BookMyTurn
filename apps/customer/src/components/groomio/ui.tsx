// Customer-app building blocks that mirror the approved prototype's markup and CSS classes.
import { router, useIsFocused } from 'expo-router';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Rect, Stop } from 'react-native-svg';
import { RouteMotion } from '../RouteMotion';
import { PressableMotion } from '../PressableMotion';
import { Icon } from '../Icon';
import { Btn, Chip, ChipRow, Gradient, Pill, Sheet } from '../kit';
import { mediaUrl } from '@/lib/groomio/api';
import type { Hairstyle, StyleRef } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { brand, colors, fonts, palette, shadows, type } from '@/theme';

export const LKR = (n: number | null | undefined) => `LKR ${Math.round(Number(n ?? 0)).toLocaleString('en-US')}`;
export const STARTING_NOTE = 'Prices shown are starting prices, not fixed prices. The final price may vary depending on your selected style and service requirements. Your barber will confirm the final price before starting the service.';
export const fmtTime = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

/** Scrolling screen column (`.cust`): 480 px wide, 16 px gutters, room for the bottom nav. */
export function Screen({ children, tabs = false, footer, testID }: { children: ReactNode; tabs?: boolean; footer?: ReactNode; testID?: string }) {
  // On web, inactive tabs and covered stack screens stay mounted; hide them from view and from screen readers.
  const focused = useIsFocused();
  return <RouteMotion><View style={{ flex: 1, backgroundColor: palette.bg, display: Platform.OS === 'web' && !focused ? 'none' : 'flex' }}>
    <ScrollView testID={testID} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: tabs ? 100 : footer ? 24 : 40, gap: 14 }}>{children}</ScrollView>
    {footer}
  </View></RouteMotion>;
}

/** Top row (`.ctop`): brand eyebrow, screen title, guest pill and notification bell. */
export function CTop({ title }: { title: string }) {
  const { isGuest, unread } = useGroomio();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={type.eyebrow}><Text style={{ textTransform: 'none', letterSpacing: 0, fontFamily: fonts.extrabold }}>{brand.name}</Text> · Customer app</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.headBold, fontSize: 16, lineHeight: 22, color: palette.text }}>{title}</Text>
        {isGuest && <Pill label="Guest" tone="grey"/>}
      </View>
    </View>
    <PressableMotion accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'} onPress={() => router.push('/notifications')} style={s.bell}>
      <Icon name="bell" color={palette.tealDark}/>
      {unread > 0 && <View style={s.badge}><Text style={s.badgeText}>{unread}</Text></View>}
    </PressableMotion>
  </View>;
}

export function BackBtn({ label = 'Back', to }: { label?: string; to?: () => void }) {
  return <Btn label={label} glyph="back" variant="soft" size="sm" style={{ alignSelf: 'flex-start' }} onPress={to ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}/>;
}

/** Teal gradient hero (`.hello`). */
export function Hello({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Gradient from={palette.tealDark} to={palette.teal} radius={22} style={[{ padding: 20 }, style]}>
    <View pointerEvents="none" style={{ position: 'absolute', right: -40, top: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.08)' }}/>
    {children}
  </Gradient>;
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text accessibilityRole="header" style={type.section}>{title}</Text>{right}</View>
    {children}
  </View>;
}

/** Illustrated salon artwork shown when a branch has no photos (prototype `art(hue, v)`). */
export function SalonArt({ hue, v = 0, style }: { hue: number; v?: number; style?: StyleProp<ViewStyle> }) {
  const id = `a${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const w = 'rgba(255,255,255,';
  return <View style={[{ overflow: 'hidden', borderRadius: 14 }, style]}>
    <Svg width="100%" height="100%" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice">
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={`hsl(${hue}, 55%, ${28 + v * 4}%)`}/><Stop offset="1" stopColor={`hsl(${hue + 20}, 60%, ${52 + v * 3}%)`}/></LinearGradient></Defs>
      <Rect width="240" height="150" fill={`url(#${id})`}/>
      {v % 3 === 0 && <>
        <Ellipse cx="160" cy="84" rx="38" ry="48" fill={`${w}0.16)`} stroke={`${w}0.5)`} strokeWidth="3"/>
        <Rect x="60" y="120" width="56" height="30" rx="12" fill={`${w}0.85)`}/><Rect x="72" y="150" width="8" height="22" fill={`${w}0.7)`}/>
        <Rect x="96" y="150" width="8" height="22" fill={`${w}0.7)`}/><Rect x="66" y="92" width="44" height="34" rx="10" fill={`${w}0.7)`}/>
      </>}
      {v % 3 === 1 && <>
        <Rect x="40" y="40" width="64" height="100" rx="8" fill={`${w}0.15)`} stroke={`${w}0.5)`} strokeWidth="3"/>
        <Rect x="130" y="40" width="64" height="100" rx="8" fill={`${w}0.15)`} stroke={`${w}0.5)`} strokeWidth="3"/>
        <Rect x="50" y="130" width="44" height="26" rx="10" fill={`${w}0.85)`}/><Rect x="140" y="130" width="44" height="26" rx="10" fill={`${w}0.85)`}/>
      </>}
      {v % 3 === 2 && <>
        <Circle cx="70" cy="30" r="9" fill="#fff" opacity={0.8}/><Circle cx="130" cy="36" r="9" fill="#fff" opacity={0.8}/><Circle cx="190" cy="30" r="9" fill="#fff" opacity={0.8}/>
        <Rect x="40" y="110" width="160" height="14" rx="7" fill={`${w}0.8)`}/><Rect x="60" y="124" width="8" height="34" fill={`${w}0.6)`}/><Rect x="172" y="124" width="8" height="34" fill={`${w}0.6)`}/>
      </>}
    </Svg>
  </View>;
}

/** Hairstyle photo tile (`.ph`): 4:5 by default, a placeholder until photos exist. */
export function StylePhoto({ style, shape = 'portrait', size, label }: { style: Pick<Hairstyle, 'name' | 'thumb'> & { images?: Hairstyle['images'] } | StyleRef | null | undefined; shape?: 'portrait' | 'square'; size?: number; label?: boolean }) {
  const [failed, setFailed] = useState(false);
  const box: StyleProp<ViewStyle> = [s.ph, size ? { width: size, height: size } : { width: '100%', aspectRatio: shape === 'square' ? 1 : 4 / 5 }, size && size <= 30 ? { borderRadius: 8 } : null];
  if (!style) return <View style={box}><View style={s.phMiss}><Icon name="scissors" size="lg" color={palette.steel}/><Text style={s.phMissB}>No style selected</Text></View></View>;
  const uri = mediaUrl('hairstyles', style.thumb ?? ('images' in style ? style.images?.[0]?.path : null));
  return <View style={box}>
    {(!uri || failed) && (size ?? 99) > 30 && <View style={s.phMiss}><Icon name="image" size="lg" color={palette.steel}/><Text style={s.phMissB}>Photos coming soon</Text>{label !== false && <Text style={s.phMissS} numberOfLines={2}>{style.name}</Text>}</View>}
    {uri && !failed && <Image source={{ uri }} onError={() => setFailed(true)} accessibilityLabel={`${style.name}, front view`} resizeMode="cover" style={StyleSheet.absoluteFill}/>}
  </View>;
}

/** Swipeable angle gallery with labelled thumbnails (`.gal`). */
export function Gallery({ style }: { style: Hairstyle }) {
  const { width } = useWindowDimensions();
  const slide = Math.min(width, 480) - 32;
  const [index, setIndex] = useState(0);
  const ref = useRef<ScrollView>(null);
  if (!style.images.length) return <StylePhoto style={style}/>;
  const go = (i: number) => { setIndex(i); ref.current?.scrollTo({ x: i * slide, animated: true }); };
  return <View style={{ gap: 8 }}>
    <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} accessibilityLabel={`${style.name} photographs. Swipe to change angle.`}
      onMomentumScrollEnd={e => setIndex(Math.round(e.nativeEvent.contentOffset.x / slide))} onScroll={e => setIndex(Math.round(e.nativeEvent.contentOffset.x / slide))} scrollEventThrottle={64}
      style={{ borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, width: slide }}>
      {style.images.map(im => <View key={im.label} style={{ width: slide - 2, aspectRatio: 4 / 5, maxHeight: 520, backgroundColor: palette.white }}>
        <Image source={{ uri: mediaUrl('hairstyles', im.path) ?? undefined }} accessibilityLabel={`${style.name}, ${im.label} view`} resizeMode="cover" style={{ width: '100%', height: '100%' }}/>
      </View>)}
    </ScrollView>
    <Text style={{ textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, color: palette.steel }}>{style.images[index]?.label} view · {index + 1} of {style.images.length}</Text>
    {style.images.length > 1 && <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      {style.images.map((im, i) => <Pressable key={im.label} accessibilityRole="button" accessibilityLabel={`Show ${im.label} view`} accessibilityState={{ selected: i === index }} onPress={() => go(i)}
        style={[s.galth, i === index && { borderColor: palette.teal, backgroundColor: palette.tealLight }]}>
        <Image source={{ uri: mediaUrl('hairstyles', im.path) ?? undefined }} resizeMode="cover" style={{ width: '100%', height: 64, borderRadius: 8, backgroundColor: palette.white }}/>
        <Text style={{ fontFamily: fonts.extrabold, fontSize: 10.5, color: i === index ? palette.tealDark : palette.steel }}>{im.label}</Text>
      </Pressable>)}
    </View>}
  </View>;
}

export function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  const r = Math.round(rating);
  return <Text accessibilityLabel={`${rating} out of 5 stars`} style={{ fontSize: size, letterSpacing: 1 }}><Text style={{ color: palette.star }}>{'★'.repeat(r)}</Text><Text style={{ color: palette.steelLight }}>{'★'.repeat(5 - r)}</Text></Text>;
}

export function Disclaimer() {
  return <View style={s.disc}><Icon name="alert" size="sm" color="#6B5A1F"/><Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 17, color: '#6B5A1F' }}>{STARTING_NOTE}</Text></View>;
}

/** Selected style chip (`.stylechip`). */
export function StyleChip({ style }: { style: StyleRef | null }) {
  if (!style) return <Text style={type.small}>No hairstyle selected</Text>;
  return <View style={s.stylechip}><StylePhoto style={style} size={30}/><Text style={{ fontFamily: fonts.bold, fontSize: 12, color: palette.tealDark }}>{style.name}</Text></View>;
}

/** Compact style row (`.mini`). */
export function MiniStyle({ style, subtitle, onPress, right }: { style: StyleRef | Hairstyle; subtitle: string; onPress?: () => void; right?: ReactNode }) {
  const body = <><StylePhoto style={style} size={56}/><View style={{ flex: 1, minWidth: 0 }}><Text style={type.label} numberOfLines={1}>{style.name}</Text><Text style={type.caption} numberOfLines={1}>{subtitle}</Text></View>{right}</>;
  return onPress ? <PressableMotion accessibilityRole="button" accessibilityLabel={style.name} onPress={onPress} style={s.mini}>{body}</PressableMotion> : <View style={s.mini}>{body}</View>;
}

export function CategoryChips({ value, onChange, lead }: { value: string; onChange: (v: string) => void; lead?: ReactNode }) {
  const { catalogue } = useGroomio();
  return <ChipRow>{lead}<Chip label="All" on={value === 'all'} onPress={() => onChange('all')}/>
    {(catalogue?.categories ?? []).map(c => <Chip key={c.id} label={c.name} on={value === c.id} onPress={() => onChange(c.id)}/>)}</ChipRow>;
}

/** Catalogue tile (`.scard`) with optional favourite heart. */
export function StyleCard({ style, onPress, heart = true }: { style: Hairstyle; onPress: () => void; heart?: boolean }) {
  const { favourites, toggleFavourite, categoryName } = useGroomio();
  const fav = favourites.includes(style.id);
  return <View style={{ flex: 1, minWidth: 0 }}>
    <PressableMotion accessibilityRole="button" accessibilityLabel={style.name} onPress={onPress} style={s.scard}>
      <StylePhoto style={style}/>
      <View><Text style={[type.label, { fontSize: 12 }]} numberOfLines={2}>{style.name}</Text><Text style={type.caption} numberOfLines={1}>{categoryName(style.category)}</Text></View>
    </PressableMotion>
    {heart && <Pressable accessibilityRole="button" accessibilityLabel={`${fav ? 'Remove from' : 'Save to'} favourites: ${style.name}`} onPress={() => void toggleFavourite(style.id)} style={s.hrt}>
      <Icon name="heart" size="sm" color={fav ? '#E0587A' : '#9AA9B0'} fill={fav ? '#E0587A' : 'none'}/>
    </Pressable>}
  </View>;
}

export function StyleGrid({ styles, onPick, heart = true, empty }: { styles: Hairstyle[]; onPick: (s: Hairstyle) => void; heart?: boolean; empty?: string }) {
  if (!styles.length) return <Text style={[type.body, { color: palette.text2 }]}>{empty ?? 'Nothing here yet.'}</Text>;
  const rows: Hairstyle[][] = [];
  for (let i = 0; i < styles.length; i += 2) rows.push(styles.slice(i, i + 2));
  return <View style={{ gap: 12 }}>{rows.map(r => <View key={r[0]!.id} style={{ flexDirection: 'row', gap: 12 }}>
    {r.map(st => <StyleCard key={st.id} style={st} heart={heart} onPress={() => onPick(st)}/>)}{r.length === 1 && <View style={{ flex: 1 }}/>}
  </View>)}</View>;
}

/** "Choose a hairstyle" sheet with category chips. */
export function StylePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (s: Hairstyle) => void }) {
  const { catalogue } = useGroomio();
  const [cat, setCat] = useState('all');
  const list = (catalogue?.styles ?? []).filter(st => cat === 'all' || st.category === cat);
  return <Sheet visible={visible} title="Choose a hairstyle" onClose={onClose}>
    <CategoryChips value={cat} onChange={setCat}/>
    <StyleGrid styles={list} heart={false} onPick={onPick} empty={catalogue ? 'No styles in this category yet.' : 'Loading hairstyles…'}/>
  </Sheet>;
}

/** "Rate your visit" sheet: five stars and an optional comment. */
export function ReviewSheet({ visible, subtitle, onClose, onSubmit }: { visible: boolean; subtitle: string; onClose: () => void; onSubmit: (rating: number, comment: string) => Promise<boolean> }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  return <Sheet visible={visible} title="Rate your visit" onClose={onClose}>
    <Text style={type.small}>{subtitle}</Text>
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
      {[1, 2, 3, 4, 5].map(n => <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} stars`} accessibilityState={{ checked: n === rating }} aria-checked={n === rating} onPress={() => setRating(n)} hitSlop={4}>
        <Text style={{ fontSize: 34, lineHeight: 40, color: n <= rating ? palette.star : palette.steelLight }}>★</Text>
      </Pressable>)}
    </View>
    <TextInput accessibilityLabel="Tell others about your visit" placeholder="Tell others about your visit" placeholderTextColor={palette.text2} multiline maxLength={200} value={comment} onChangeText={setComment}
      style={s.textarea}/>
    <Btn label="Submit review" block loading={busy} onPress={async () => { setBusy(true); const ok = await onSubmit(rating, comment.trim()); setBusy(false); if (ok) { setComment(''); setRating(5); } }}/>
  </Sheet>;
}

export function Empty({ icon, title, body, action }: { icon: 'ticket' | 'clock' | 'bell'; title: string; body: string; action?: ReactNode }) {
  return <View style={{ alignItems: 'center', gap: 14, paddingTop: 30 }}>
    <View style={{ width: 80, height: 80, borderRadius: 24, backgroundColor: palette.tealLight, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size="lg" color={palette.teal}/></View>
    <Text accessibilityRole="header" style={type.section}>{title}</Text>
    <Text style={[type.body, { color: palette.text2, textAlign: 'center', maxWidth: 280 }]}>{body}</Text>
    {action}
  </View>;
}

export const s = StyleSheet.create({
  bell: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, backgroundColor: palette.bad, borderRadius: 99, paddingHorizontal: 5, minWidth: 16 },
  badgeText: { color: colors.onAction, fontFamily: fonts.extrabold, fontSize: 10, lineHeight: 16, textAlign: 'center' },
  ph: { position: 'relative', borderRadius: 14, overflow: 'hidden', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line },
  phMiss: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 3, padding: 8 },
  phMissB: { fontFamily: fonts.bold, fontSize: 11, color: palette.tealDark, textAlign: 'center' },
  phMissS: { fontFamily: fonts.semibold, fontSize: 10.5, color: palette.steel, opacity: 0.85, textAlign: 'center' },
  galth: { width: 72, borderWidth: 2, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 12, padding: 3, alignItems: 'center', gap: 2 },
  disc: { flexDirection: 'row', gap: 6, backgroundColor: palette.noteSoft, borderWidth: 1, borderColor: palette.noteBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  stylechip: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8, backgroundColor: palette.tealLight, borderRadius: 12, paddingVertical: 5, paddingRight: 10, paddingLeft: 5 },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderWidth: 1, borderColor: palette.line, borderRadius: 14, backgroundColor: palette.white },
  scard: { borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 16, padding: 8, gap: 8 },
  hrt: { position: 'absolute', top: 14, right: 14, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  textarea: { minHeight: 76, borderWidth: 1.5, borderColor: palette.line, borderRadius: 12, padding: 12, fontFamily: fonts.medium, fontSize: 14, color: palette.text, textAlignVertical: 'top' },
  codeTag: { fontFamily: fonts.headBold, fontSize: 12, letterSpacing: 0.6, color: palette.tealDark, backgroundColor: palette.tealLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  cta: { boxShadow: shadows.cta },
});
