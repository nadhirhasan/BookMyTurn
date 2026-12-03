// Live-queue visuals from the prototype: countdown card, token ticket, progress ring, lane and steps.
import { useEffect, useState } from 'react';
import { Animated, Easing, ScrollView, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Eyebrow, Gradient, ProgressBar } from '../kit';
import { Icon } from '../Icon';
import { useMotionPreference } from '../RouteMotion';
import { countdownText } from '@/lib/groomio/time';
import type { Ticket } from '@/lib/groomio/types';
import { fonts, palette, type } from '@/theme';


export const statusText = (t: Ticket) => ({
  not_arrived: 'Not arrived', arrived: 'Arrived', waiting: 'Waiting', in_service: 'In service', completed: 'Completed',
  cancelled: 'Cancelled', absent: 'Absent', expired: 'Arrival expired',
}[t.status]);

export function CountdownCard({ left, windowMinutes }: { left: number; windowMinutes: number }) {
  const reduced = useMotionPreference();
  const tone = left < 2 * 60000 ? 'crit' : left < 5 * 60000 ? 'warn' : 'ok';
  const [from, to] = tone === 'crit' ? ['#9C2F2A', '#D2504B'] : tone === 'warn' ? ['#9A6410', '#C98418'] : [palette.tealDark, palette.teal];
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (tone !== 'crit' || reduced) { pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: false }), Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: false })]));
    loop.start(); return () => loop.stop();
  }, [tone, reduced, pulse]);
  return <Animated.View style={{ borderRadius: 22, boxShadow: pulse.interpolate({ inputRange: [0, 1], outputRange: ['0 0 0 0px rgba(210,80,75,0)', '0 0 0 6px rgba(210,80,75,0.25)'] }) } as object}>
    <Gradient from={from} to={to} angle={160} radius={22} style={{ padding: 20, alignItems: 'center' }}>
      <Eyebrow color="#fff" style={{ opacity: 0.85 }}>Time left to arrive</Eyebrow>
      <Text accessibilityRole="timer" accessibilityLabel={`${Math.floor(left / 60000)} minutes ${Math.floor((left % 60000) / 1000)} seconds left to arrive`}
        style={{ fontFamily: fonts.headBold, fontSize: 64, lineHeight: 68, letterSpacing: 1.2, color: '#fff', marginTop: 6, marginBottom: 10, fontVariant: ['tabular-nums'] }}>{countdownText(left)}</Text>
      <ProgressBar value={(left / (windowMinutes * 60000)) * 100} track="rgba(255,255,255,0.25)" fill="#fff" style={{ alignSelf: 'stretch' }}/>
      <Text style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: '#fff', opacity: 0.92, marginTop: 10, textAlign: 'center' }}>Please arrive at the salon before the timer reaches zero.</Text>
    </Gradient>
  </Animated.View>;
}

export function TokenCard({ ticket }: { ticket: Ticket }) {
  const st = statusText(ticket);
  const cell = (label: string, value: string) => <View style={{ width: '50%', paddingRight: 8, paddingBottom: 12 }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: '#fff', opacity: 0.75 }}>{label}</Text>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 15, lineHeight: 21, color: '#fff' }} numberOfLines={2}>{value}</Text>
  </View>;
  return <View style={{ position: 'relative' }}>
    <Gradient from={palette.tealDark} to={palette.teal} stop={0.7} angle={160} radius={22} style={{ padding: 22 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Eyebrow color="#fff" style={{ opacity: 0.85 }}>Your queue</Eyebrow>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={[type.pill, { color: '#fff' }]}>{st}</Text></View>
      </View>
      <Eyebrow color="#fff" style={{ opacity: 0.7, marginTop: 12 }}>Queue token</Eyebrow>
      <Text accessibilityLabel={`Queue token ${ticket.token}`} style={{ fontFamily: fonts.headBold, fontSize: 40, lineHeight: 48, letterSpacing: 2.4, color: '#fff' }}>{ticket.token}</Text>
      <Text style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 12, color: '#fff', opacity: 0.9, marginTop: 2 }}>{ticket.salon.name}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, paddingTop: 24, borderTopWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.35)' }}>
        {cell('Customer', ticket.name)}{cell('Service', ticket.service)}
        {cell('Customers ahead', String(ticket.status === 'in_service' || ticket.status === 'completed' ? 0 : ticket.ahead))}{cell('Status', st)}
      </View>
    </Gradient>
    <View pointerEvents="none" style={{ position: 'absolute', top: 150, left: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: palette.bg }}/>
    <View pointerEvents="none" style={{ position: 'absolute', top: 150, right: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: palette.bg }}/>
  </View>;
}

export function Ring({ progress, value, caption }: { progress: number; value: string; caption: string }) {
  const reduced = useMotionPreference();
  const C = 439.8;
  const [offset] = useState(() => new Animated.Value(C));
  const [dash, setDash] = useState(C);
  useEffect(() => { const id = offset.addListener(({ value }) => setDash(value)); return () => offset.removeListener(id); }, [offset]);
  useEffect(() => {
    const a = Animated.timing(offset, { toValue: C * (1 - Math.max(0, Math.min(1, progress))), duration: reduced ? 0 : 1000, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false });
    a.start(); return () => a.stop();
  }, [progress, reduced, offset]);
  return <View style={{ width: 170, height: 170, alignSelf: 'center' }} accessible accessibilityLabel={`${value} ${caption}`}>
    <View style={{ width: 170, height: 170, transform: [{ rotate: '-90deg' }] }}><Svg width={170} height={170} viewBox="0 0 160 160">
      <Circle cx={80} cy={80} r={70} fill="none" stroke={palette.tealLight} strokeWidth={12}/>
      <Circle cx={80} cy={80} r={70} fill="none" stroke={palette.teal} strokeWidth={12} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={dash}/>
    </Svg></View>
    <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: 44, lineHeight: 46, color: palette.tealDark }}>{value}</Text>
      <Text style={[type.caption, { fontFamily: fonts.bold }]}>{caption}</Text>
    </View>
  </View>;
}

function LaneDot({ label, me, serving }: { label: string; me: boolean; serving: boolean }) {
  const reduced = useMotionPreference();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!serving || reduced) return;
    const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: false }), Animated.timing(pulse, { toValue: 0, duration: 800, useNativeDriver: false })]));
    loop.start(); return () => loop.stop();
  }, [serving, reduced, pulse]);
  const size = me ? 36 : 28;
  return <Animated.View accessibilityLabel={me ? 'You' : serving ? `${label}, being served` : label}
    style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: me ? palette.tealDark : serving ? palette.teal : palette.steelLight,
      boxShadow: me ? `0 0 0 4px ${palette.tealLight}` : serving ? pulse.interpolate({ inputRange: [0, 1], outputRange: ['0 0 0 0px rgba(6,148,148,0)', '0 0 0 6px rgba(6,148,148,0.2)'] }) : undefined } as object}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 10, color: '#fff' }}>{label}</Text>
  </Animated.View>;
}
export function Lane({ ticket }: { ticket: Ticket }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 6 }}>
    {ticket.lane.map((l, i) => <LaneDot key={`${l.label}-${i}`} {...l}/>)}
  </ScrollView>;
}

export function Steps({ stage }: { stage: number }) {
  const labels = ['Joined', 'On the way', 'Arrived', 'In service', 'Done'];
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessibilityLabel={`Step ${Math.min(stage + 1, 5)} of 5: ${labels[Math.min(stage, 4)]}`}>
    <View style={{ position: 'absolute', left: '8%', right: '8%', top: 11, height: 3, backgroundColor: palette.steelLight }}/>
    {labels.map((l, i) => { const done = i < stage, cur = i === stage; return <View key={l} style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 4, backgroundColor: done || cur ? palette.teal : palette.steelLight }}>
        {done ? <Icon name="check" size="sm" color="#fff"/> : <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 10.5, color: '#fff' }}>{i + 1}</Text>}
      </View>
      <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 10.5, textAlign: 'center', color: cur ? palette.tealDark : palette.text2 }}>{l}</Text>
    </View>; })}
  </View>;
}
