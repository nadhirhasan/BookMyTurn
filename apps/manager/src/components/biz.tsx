// Business-app building blocks that mirror the approved prototype's markup and CSS classes
// (.bhead, .otabs, .role, .stat, .qe, .code-tag, .sec-h, .pr, .nowserve).
import { useEffect, useState, type ReactNode } from 'react';
import { Animated } from 'react-native';
import { useEnter } from '@customer/components/RouteMotion';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@customer/components/Icon';
import { BrandMark, Btn, Card, Gradient, Pill, Sheet } from '@customer/components/kit';
import { StylePhoto } from '@customer/components/groomio/media';
import { ROLE_LABEL, STATUS_LABEL, type Availability, type Entry, type EntryStatus, type Role } from '@/lib/staff/types';
import { TABS, useBusiness } from '@/providers/BusinessProvider';
import { brand, fonts, palette, type } from '@/theme';

export const LKR = (n: number | null | undefined) => `LKR ${Math.round(Number(n ?? 0)).toLocaleString('en-US')}`;
export const fmtT = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
export const shortBranch = (name: string) => name.replace(/\s+Branch$/, '');
export const initials = (name: string) => name.trim().split(/\s+/).map(w => w[0] ?? '').slice(0, 2).join('').toUpperCase();
export const statusTone = (s: Availability) => s === 'available' ? 'ok' : s === 'break' ? 'warn' : 'grey';

/** The page: business header, role tabs and the active tab's content. */
export function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { tab } = useBusiness();
  // A tab change replays the prototype's entrance (fade in while rising 10px).
  const { style } = useEnter(tab);
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <ScrollView key={tab} testID="biz-page" keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} stickyHeaderIndices={[1]}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, paddingHorizontal: 14 }}>
      <BizHeader/>
      <TabBar/>
      <Animated.View style={[{ gap: 14 }, style]}>{children}</Animated.View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

/** `.demo-pill`: the outlined DEMO badge for sample businesses. */
export function DemoPill() {
  return <View accessibilityLabel="Sample data only" style={{ borderWidth: 1.5, borderColor: palette.teal, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 9.5, lineHeight: 13, letterSpacing: 1.1, color: palette.tealDark }}>DEMO</Text>
  </View>;
}

export function RolePill({ role, admin = false }: { role: Role; admin?: boolean }) {
  const bg = admin ? palette.teal : role === 'manager' ? palette.steel : role === 'receptionist' ? '#7a8f99' : role === 'barber' ? palette.tealDark : palette.teal;
  return <View style={{ alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: bg }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.63, textTransform: 'uppercase', color: '#fff' }}>{admin ? 'Platform admin' : ROLE_LABEL[role]}</Text>
  </View>;
}

function BizHeader() {
  const { me, sel, setSel, board, signOut, switchStaff } = useBusiness();
  const [picking, setPicking] = useState(false);
  if (!me) return null;
  const branches = me.role === 'owner' ? board?.branches ?? [] : [];
  const current = branches.find(b => b.id === sel);
  return <Card style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 12 }}>
    <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' }}><Icon name="building" size="lg" color="#fff"/></View>
    <View style={{ flex: 1, minWidth: 150 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <Text style={type.eyebrow}><Text style={{ textTransform: 'none', letterSpacing: 0 }}>{brand.name}</Text> · Business app</Text>
        {me.business.demo && <DemoPill/>}
      </View>
      <Text accessibilityRole="header" style={[type.title, { fontSize: 19, lineHeight: 24 }]}>{me.business.name}</Text>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, flexShrink: 1, maxWidth: '100%' }}>
      {me.role === 'owner' && branches.length > 0
        ? <Pressable accessibilityRole="button" accessibilityLabel={`Branch selector: ${current ? current.name : 'All branches'}`} onPress={() => setPicking(true)} style={b.select}>
          <Text style={b.selectText}>{current ? current.name : 'All branches'}</Text><Text style={{ color: palette.steel, fontSize: 11 }}>▾</Text>
        </Pressable>
        : me.branch && <Pill label={me.branch.name}/>}
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: palette.text }}>{me.name}</Text>
        <RolePill role={me.role}/>
      </View>
      <Btn label="Log out" glyph="logout" variant="soft" size="sm" onPress={() => void signOut()}/>
    </View>
    {me.memberships.length > 1 && <View style={{ flexBasis: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {me.memberships.filter(m => m.staffId !== me.staffId).map(m => <Btn key={m.staffId} size="sm" variant="ghost" label={`Switch to ${m.business}${m.branch ? ` · ${shortBranch(m.branch)}` : ''} (${ROLE_LABEL[m.role]})`} onPress={() => switchStaff(m.staffId)}/>)}
    </View>}
    <Sheet visible={picking} title="Choose branch" onClose={() => setPicking(false)}>
      {[{ id: 'all', name: 'All branches' }, ...branches].map(o => <Option key={o.id} label={o.name} on={sel === o.id} onPress={() => { setSel(o.id); setPicking(false); }}/>)}
    </Sheet>
  </Card>;
}

function TabBar() {
  const { me, tab, setTab, board } = useBusiness();
  if (!me) return null;
  const serving = me.role === 'barber' && board?.entries.some(e => e.status === 'in_service' && e.barber?.id === me.staffId);
  return <View style={{ backgroundColor: palette.bg, paddingTop: 6, paddingBottom: 10, marginBottom: 6 }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: 6 }}>
      {TABS[me.role].map(t => { const on = t.key === tab; return <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={t.label} onPress={() => setTab(t.key)}
        style={[b.otab, on && b.otabOn]}>
        <Icon name={t.icon} size="sm" color={on ? '#fff' : palette.steel}/>
        <Text style={[b.otabText, on && { color: '#fff' }]}>{t.label}</Text>
        {t.key === 'serve' && serving && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? '#fff' : palette.ok }}/>}
      </Pressable>; })}
    </ScrollView>
  </View>;
}

export function Option({ label, sub, on, onPress, disabled = false }: { label: string; sub?: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} aria-checked={on} accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[b.option, on && { borderColor: palette.teal, backgroundColor: palette.tealLight }, disabled && { opacity: 0.5 }]}>
    <View style={{ flex: 1 }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, color: palette.text }}>{label}</Text>{sub ? <Text style={type.caption}>{sub}</Text> : null}</View>
    {on && <Icon name="check" size="sm" color={palette.teal}/>}
  </Pressable>;
}

/** A form select (`<select class="in">`): shows the value and opens a list. */
export function Picker<T extends string>({ label, value, options, onChange, style, compact = false }: { label: string; value: T; options: { value: T; label: string; sub?: string; disabled?: boolean }[]; onChange: (v: T) => void; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const cur = options.find(o => o.value === value);
  return <View style={[{ gap: 5 }, style]}>
    {!compact && <Text style={type.fieldLabel}>{label}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${cur?.label ?? 'Choose'}`} onPress={() => setOpen(true)} style={[b.select, compact ? { minHeight: 34, paddingVertical: 6 } : { minHeight: 46 }]}>
      <Text numberOfLines={1} style={[b.selectText, { flex: 1 }]}>{cur?.label ?? 'Choose'}</Text><Text style={{ color: palette.steel, fontSize: 11 }}>▾</Text>
    </Pressable>
    <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
      {options.map(o => <Option key={o.value} label={o.label} sub={o.sub} on={o.value === value} disabled={o.disabled} onPress={() => { onChange(o.value); setOpen(false); }}/>)}
    </Sheet>
  </View>;
}

/** Opening and closing times in half hours, 05:00 to 23:30. */
const SLOTS = Array.from({ length: 38 }, (_, i) => { const m = 300 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; });
const clock = (t: string) => { const [h, m] = t.split(':').map(Number); return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h! < 12 ? 'AM' : 'PM'}`; };
export function TimeField({ label, value, onChange, style }: { label: string; value: string; onChange: (v: string) => void; style?: StyleProp<ViewStyle> }) {
  const options = (SLOTS.includes(value) ? SLOTS : [...SLOTS, value].sort()).map(t => ({ value: t, label: `${t}  ·  ${clock(t)}` }));
  return <Picker style={style} label={label} value={value} options={options} onChange={onChange}/>;
}
/** Opens and Closes side by side; closing must be after opening. */
export function HoursFields({ opensAt, closesAt, onChange }: { opensAt: string; closesAt: string; onChange: (v: { opensAt: string; closesAt: string }) => void }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>
    <TimeField style={{ flex: 1 }} label="Opens" value={opensAt} onChange={v => onChange({ opensAt: v, closesAt })}/>
    <TimeField style={{ flex: 1 }} label="Closes" value={closesAt} onChange={v => onChange({ opensAt, closesAt: v })}/>
  </View>;
}

export function CodeTag({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[b.code, style]}>{children}</Text>;
}

export function Stat({ value, label, small = false, style }: { value: ReactNode; label: ReactNode; small?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[b.stat, small && { padding: 8 }, style]}>
    <Text style={[b.statValue, small && { fontSize: 17 }]}>{value}</Text>
    <Text style={b.statLabel}>{label}</Text>
  </View>;
}
export function Grid({ cols, children, gap = 10 }: { cols: number; children: ReactNode; gap?: number }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
    {(Array.isArray(children) ? children : [children]).filter(Boolean).map((c, i) => <View key={i} style={{ flexBasis: `${100 / cols - 4}%`, flexGrow: 1 }}>{c}</View>)}
  </View>;
}

export function SecHead({ title, sub, count, right }: { title: string; sub?: string; count?: number; right?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
    <View style={right ? { flexGrow: 1, flexShrink: 1, flexBasis: 260 } : { flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={type.section}>{title}</Text>{sub ? <Text style={[type.caption, { fontSize: 11 }]}>{sub}</Text> : null}</View>
    {count != null && <View style={b.n}><Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 12, color: '#fff' }}>{count}</Text></View>}
    {right}
  </View>;
}

export function Muted({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return <Card flat style={center ? { alignItems: 'center' } : undefined}><Text style={[type.small, center && { textAlign: 'center' }]}>{children}</Text></Card>;
}

/** Arrival time left for a remote entry, on the server clock. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(t); }, [intervalMs]);
  return now;
}
export const cdText = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

export const statPill = (status: EntryStatus) => statusPill({ status } as Entry);
export function statusPill(e: Pick<Entry, 'status'>) {
  switch (e.status) {
    case 'in_service': return <Pill label="In service"/>;
    case 'completed': return <Pill tone="ok" label="Completed"/>;
    case 'absent': return <Pill tone="warn" label="Absent"/>;
    case 'expired': return <Pill tone="warn" label="Arrival expired"/>;
    case 'cancelled': return <Pill tone="bad" label="Cancelled"/>;
    default: return <Pill tone="grey" label="Waiting"/>;
  }
}

export type EntryActions = {
  verify?: () => void; start?: { onPress: () => void; disabled: boolean }; assign?: ReactNode; absent?: () => void; cancel?: () => void;
  reinstate?: () => void; openServe?: () => void; viewRef?: () => void; resend?: () => void;
};

/** One queue entry (`.qe`) with the actions the signed-in role may take. */
export function EntryCard({ e, showBranch, branchName, actions, now, skew }: { e: Entry; showBranch?: boolean; branchName?: string; actions: EntryActions; now: number; skew: number }) {
  const away = e.status === 'not_arrived';
  const left = away && e.deadline ? Math.max(0, new Date(e.deadline).getTime() - (now + skew)) : 0;
  const ended = e.status !== 'not_arrived' && e.status !== 'arrived' && e.status !== 'waiting' && e.status !== 'in_service';
  return <View testID={`entry-${e.token}`} accessibilityLabel={`${e.token} ${e.name}`} style={b.qe}>
    <CodeTag>{e.token}</CodeTag>
    <View style={{ flex: 1, minWidth: 200, gap: 3 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, color: palette.text }}>{e.name}</Text>
        <Pill tone={e.type === 'remote' ? 'teal' : 'grey'} label={e.type === 'remote' ? 'Remote' : 'Walk-in'}/>
        <Pill tone={e.arrived ? 'ok' : 'grey'} label={e.arrived ? 'Arrived' : 'Not arrived'}/>
        {away && <Pill tone={left < 5 * 60000 ? 'warn' : 'teal'} label={`${cdText(left)} to arrive`}/>}
        {e.status !== 'not_arrived' && e.status !== 'arrived' && e.status !== 'waiting' && e.status !== 'in_service' && statusPill(e)}
        {showBranch && branchName && <Pill tone="grey" label={shortBranch(branchName)}/>}
      </View>
      <Text style={type.caption}>{e.service.name} · joined {fmtT(e.joinedAt)}{e.arrivedAt ? ` · arrived ${fmtT(e.arrivedAt)}` : ''} · {e.barber ? e.barber.name : 'Any barber'}</Text>
      {(e.hairstyle || e.hasPhoto) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 }}>
        {e.hairstyle && <View style={b.stylechip}><StylePhoto style={e.hairstyle} size={30}/><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 12, color: palette.tealDark }}>{e.hairstyle.name}</Text></View>}
        {e.styleAlert && <Pill tone="warn" label="Style updated by customer"/>}
        {actions.viewRef && <Btn size="sm" variant="soft" glyph="eye" label="View reference photo" onPress={actions.viewRef}/>}
      </View>}
      {!!e.notes && <Text style={[type.caption, { color: palette.text }]}><Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>Note:</Text> {e.notes}</Text>}
      {e.status === 'completed' && <Text style={type.caption}>Branch start {LKR(e.price.start)} · Agreed <Text style={{ flexShrink: 1, fontFamily: fonts.bold, color: palette.text }}>{LKR(e.price.agreed)}</Text> · Collected <Text style={{ flexShrink: 1, fontFamily: fonts.bold, color: palette.text }}>{LKR(e.price.collected)}</Text></Text>}
    </View>
    {!ended || actions.reinstate ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '100%' }}>
      {actions.verify && <Btn size="sm" glyph="shield" label="Verify arrival" onPress={actions.verify}/>}
      {actions.start && <Btn size="sm" glyph="play" label="Start service" disabled={actions.start.disabled} onPress={actions.start.onPress}/>}
      {actions.assign}
      {actions.absent && <Btn size="sm" variant="danger" label="Customer absent" onPress={actions.absent}/>}
      {actions.cancel && <Btn size="sm" variant="danger" label="Cancel" accessibilityLabel={`Cancel ${e.token}`} onPress={actions.cancel}/>}
      {actions.reinstate && <Btn size="sm" label="Reinstate" onPress={actions.reinstate}/>}
      {e.status === 'in_service' && (actions.openServe ? <Btn size="sm" label="Open service screen" onPress={actions.openServe}/>
        : <Pill label={e.price.status === 'agreed' ? 'Price agreed' : e.price.status === 'proposed' ? 'Price proposed' : 'Price pending'}/>)}
    </View> : null}
    {actions.resend && <View style={{ flexBasis: '100%', alignItems: 'flex-end' }}><Btn size="sm" variant="ghost" glyph="bell" label="Resend queue alert" onPress={actions.resend}/></View>}
  </View>;
}

/** `.nowserve`: teal border with a light teal fade, for the barber's current customer. */
export function NowServe({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Gradient from={palette.tealLight} to={palette.white} angle={160} stop={0.55} radius={18} style={[{ borderWidth: 2, borderColor: palette.teal, padding: 16, boxShadow: '0 1px 2px rgba(36,52,58,0.05), 0 8px 24px rgba(36,52,58,0.07)' }, style]}>{children}</Gradient>;
}

export function IconTile({ name, size = 70 }: { name: IconName; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.31, backgroundColor: palette.tealLight, alignItems: 'center', justifyContent: 'center' }}><Icon name={name} size="lg" color={palette.teal}/></View>;
}
export { BrandMark };

export const b = StyleSheet.create({
  otab: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  otabOn: { backgroundColor: palette.teal, borderColor: palette.teal },
  otabText: { fontFamily: fonts.extrabold, fontSize: 13, lineHeight: 17, color: palette.steel },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, minWidth: 140, maxWidth: '100%', flexShrink: 1 },
  selectText: { fontFamily: fonts.semibold, fontSize: 13.5, color: palette.text },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: palette.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: palette.white },
  code: { alignSelf: 'flex-start', fontFamily: fonts.headBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6, backgroundColor: palette.tealLight, color: palette.tealDark, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  stat: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line },
  statValue: { fontFamily: fonts.headBold, fontSize: 22, lineHeight: 28, color: palette.tealDark },
  statLabel: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 15, color: palette.text2 },
  n: { backgroundColor: palette.steel, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 1 },
  qe: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: palette.line, borderRadius: 14, backgroundColor: palette.white },
  stylechip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.tealLight, borderRadius: 12, paddingLeft: 5, paddingRight: 10, paddingVertical: 5 },
  prL: { fontFamily: fonts.extrabold, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.63, textTransform: 'uppercase', color: palette.steel },
  prV: { fontFamily: fonts.headBold, fontSize: 18, lineHeight: 24, color: palette.text, marginTop: 2 },
  prDim: { fontFamily: fonts.semibold, fontSize: 14, color: palette.text2 },
});
export const STATUS = STATUS_LABEL;
