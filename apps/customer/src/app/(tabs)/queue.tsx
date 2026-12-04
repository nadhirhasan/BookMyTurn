import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Btn, Card, Eyebrow, Gradient, ProgressBar, useToast } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { CTop, Empty, LKR, MiniStyle, ReviewSheet, Screen, Stars, StylePicker, fmtTime } from '@/components/groomio/ui';
import { CountdownCard, Lane, Ring, Steps, TokenCard } from '@/components/groomio/queue-parts';
import { api } from '@/lib/groomio/api';
import { mapsUrl } from '@/lib/groomio/links';
import { useCountdown } from '@/lib/groomio/time';
import { isActive, type Ticket, type TicketRef } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

function PriceRows({ t }: { t: Ticket }) {
  const box = (label: string, value: string, tone?: 'ok' | 'dim') => <View style={{ flex: 1, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 10.5, letterSpacing: 0.6, textTransform: 'uppercase', color: palette.steel }}>{label}</Text>
    <Text style={tone === 'dim' ? { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 22, color: palette.text2, marginTop: 2 } : { fontFamily: fonts.headBold, fontSize: 18, lineHeight: 24, marginTop: 2, color: tone === 'ok' ? palette.okInk : palette.text }}>{value}</Text>
  </View>;
  if (t.status === 'completed') return <View style={{ flexDirection: 'row', gap: 8 }}>{box('Final price', LKR(t.price.agreed), 'ok')}{box('Amount paid', LKR(t.price.collected ?? t.price.agreed), 'ok')}</View>;
  if (t.status === 'in_service' && t.price.status) {
    const agreed = t.price.status === 'agreed';
    return <View style={{ flexDirection: 'row', gap: 8 }}>{box(agreed ? 'Agreed price' : 'Price proposed', LKR(agreed ? t.price.agreed : t.price.proposed), agreed ? 'ok' : undefined)}{box('Status', agreed ? 'Agreed' : 'Awaiting your reply', 'dim')}</View>;
  }
  return null;
}

export default function MyQueue() {
  const { ticket: t, ticketRef, adoptTicket, applyTicket, refreshTicket, refreshSalons } = useGroomio();
  const toast = useToast();
  const left = useCountdown(t);
  const [picker, setPicker] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { void refreshTicket(); }, [refreshTicket]));

  if (!t || !ticketRef) return <Screen tabs testID="queue"><CTop title="Your queue"/>
    <Empty icon="ticket" title="You are not in a queue" body="Pick a salon and join. Your live tracker will appear here. No account needed." action={<Btn label="Find a salon" onPress={() => router.navigate('/')}/>}/>
  </Screen>;

  const ref: TicketRef = ticketRef;
  const run = async (name: string, action: () => Promise<Ticket | void>, done?: (r: Ticket | void) => void) => {
    setBusy(name);
    try { const r = await action(); if (r) applyTicket(r); done?.(r); } catch (e) { toast((e as Error).message); }
    setBusy(null);
  };
  const rejoin = () => run('rejoin', async () => { const r = await api.rejoin(ref); adoptTicket(r.ticket, r.key); void refreshSalons(); toast(`Rejoined as ${r.ticket.token}`, 'good'); });
  const st = t.status;
  const present = st === 'arrived' || st === 'waiting';
  const beforeService = st === 'not_arrived' || present;
  const stage = st === 'completed' ? 4 : st === 'in_service' ? 3 : present ? 2 : 1;
  const join = t.aheadAtJoin || t.ahead || 1;
  const prog = st === 'in_service' ? t.progress / 100 : st === 'completed' ? 1 : Math.max(0, Math.min(0.95, 1 - t.ahead / Math.max(join, 1)));
  const barber = t.barber?.name ?? 'your barber';
  const hasPrice = st === 'completed' || (st === 'in_service' && !!t.price.status);

  return <Screen tabs testID="queue">
    <CTop title="Your queue"/>
    {st === 'in_service' && <Gradient from={palette.turnFrom} to={palette.turnTo} radius={18} style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite">
        <Icon name="bell" size="lg" color="#fff"/>
        <View><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 16, color: '#fff' }}>It&apos;s your turn!</Text><Text style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 12, color: '#fff', opacity: 0.9 }}>Please go to {barber}&apos;s chair.</Text></View>
      </View>
    </Gradient>}
    {st === 'in_service' && (t.price.status === 'proposed' || t.price.status === 'discuss') && <Card style={{ borderWidth: 2, borderColor: palette.teal, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="coin" size="lg" color={palette.text}/>
        <View style={{ flex: 1 }}><Text style={type.label}>Confirm your price</Text>
          <Text style={type.small}>{barber} proposed <Text style={{ flexShrink: 1, fontFamily: fonts.bold, color: palette.text }}>{LKR(t.price.proposed)}</Text> for {t.service}.</Text>
          {t.price.status === 'discuss' && <Text style={[type.caption, { marginTop: 2 }]}>You asked to discuss the price. Your barber will talk to you.</Text>}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Btn label={`Agree to ${LKR(t.price.proposed)}`} glyph="check" loading={busy === 'agree'} onPress={() => void run('agree', () => api.agree(ref), r => r && toast(`You agreed to ${LKR(r.price.agreed)}. The service continues.`, 'good'))}/>
        {t.price.status === 'proposed' && <Btn label="Ask to discuss" variant="ghost" loading={busy === 'discuss'} onPress={() => void run('discuss', () => api.discuss(ref), () => toast('Your barber has been asked to discuss the price with you.'))}/>}
      </View>
    </Card>}
    {st === 'in_service' && !t.price.status && <Card flat style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.tealLight }}>
      <Icon name="coin" color={palette.text}/><Text style={[type.small, { color: palette.text, flex: 1 }]}>Your barber will tell you the price for your service before it continues.</Text>
    </Card>}
    {st === 'expired' && <Card style={{ borderColor: palette.warn, gap: 14 }}>
      <Text style={type.label}>Your arrival time ended</Text>
      <Text style={type.small}>You did not arrive within {t.salon.arrivalWindow} minutes, so your place was released. Nothing was deleted. You can rejoin, or ask the salon to reinstate you.</Text>
      <Btn label="Rejoin the queue" size="sm" style={{ alignSelf: 'flex-start' }} loading={busy === 'rejoin'} onPress={() => void rejoin()}/>
    </Card>}
    {st === 'absent' && <Card style={{ borderColor: palette.bad }}>
      <Text style={type.label}>Marked absent</Text>
      <Text style={type.small}>The salon marked you absent. You can rejoin at the back of the queue.</Text>
      <Btn label="Rejoin queue" size="sm" style={{ alignSelf: 'flex-start', marginTop: 8 }} loading={busy === 'rejoin'} onPress={() => void rejoin()}/>
    </Card>}
    {st === 'cancelled' && <Card>
      <Text style={type.label}>Queue entry cancelled</Text>
      <Btn label="Back to salons" size="sm" style={{ alignSelf: 'flex-start', marginTop: 8 }} onPress={() => router.navigate('/')}/>
    </Card>}
    {st === 'not_arrived' && <CountdownCard left={left} windowMinutes={t.salon.arrivalWindow}/>}
    <TokenCard ticket={t}/>
    {st === 'not_arrived' && t.code && <Card style={{ alignItems: 'center', gap: 6, borderWidth: 2, borderStyle: 'dashed', borderColor: palette.teal }}>
      <Eyebrow>Arrival verification code</Eyebrow>
      <Text accessibilityLabel={`Arrival verification code ${t.code.split('').join(' ')}`} style={{ fontFamily: fonts.headBold, fontSize: 44, lineHeight: 50, letterSpacing: 9.7, paddingLeft: 9.7, color: palette.tealDark, fontVariant: ['tabular-nums'] }}>{t.code}</Text>
      <Text style={[type.label, { fontSize: 12, textAlign: 'center' }]}>Show this code to the barber when you arrive.</Text>
      <Text style={[type.caption, { textAlign: 'center' }]}>Keep it private. Do not share it or post it. It only works once.</Text>
    </Card>}
    {t.arrivedAt && t.type === 'remote' && (st === 'arrived' || st === 'in_service') && <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.okSoft, borderColor: palette.okBorder }}>
      <Icon name="check" size="lg" color={palette.text}/>
      <View><Text style={type.label}>Arrival verified at {fmtTime(t.arrivedAt)}</Text><Text style={type.caption}>You are checked in. Wait to be called.</Text></View>
    </Card>}
    {(beforeService || st === 'in_service' || st === 'completed') && <Card style={{ gap: 14 }}>
      <Ring progress={prog} value={beforeService ? String(t.ahead) : st === 'in_service' ? `${Math.round(t.progress)}%` : '✓'} caption={beforeService ? 'customers ahead' : st === 'in_service' ? 'service progress' : 'all done'}/>
      <View><Eyebrow>Queue at {t.salon.branch}</Eyebrow><Lane ticket={t}/></View>
      <Steps stage={stage}/>
      {st === 'in_service' && <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.caption, { fontFamily: fonts.bold, color: palette.text }]}>Service progress</Text><Text style={[type.caption, { fontFamily: fonts.bold, color: palette.text }]}>{Math.round(t.progress)}%</Text></View>
        <ProgressBar value={t.progress}/>
      </View>}
    </Card>}
    {hasPrice && <Card style={{ gap: 10 }}><Eyebrow>{st === 'completed' ? 'Your bill' : 'Price'}</Eyebrow><PriceRows t={t}/></Card>}
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Eyebrow>Your hairstyle</Eyebrow>
        {beforeService && <Btn label={t.hairstyle ? 'Change style' : 'Choose style'} variant="soft" size="sm" onPress={() => setPicker(true)}/>}
      </View>
      {t.hairstyle ? <MiniStyle style={t.hairstyle} subtitle={`${t.hairstyle.category} · tap for all angles`} onPress={() => router.push({ pathname: '/style/[id]', params: { id: t.hairstyle!.id } })} right={<Icon name="eye" size="sm" color={palette.text}/>}/>
        : <Text style={type.small}>No hairstyle selected. You can add one before the service begins.</Text>}
      {t.styleChangedAt && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="check" size="sm" color={palette.text2}/><Text style={type.caption}>Barber informed of your change at {fmtTime(t.styleChangedAt)}.</Text></View>}
      {st === 'in_service' && <Text style={type.caption}>The service has started, so the style can no longer be changed here. Talk to your barber.</Text>}
      {!!t.notes && <Text style={[type.small, { color: palette.text }]}><Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>Your note:</Text> {t.notes}</Text>}
    </Card>
    {isActive(st) && !!ref.key && <Card flat style={{ gap: 4 }}>
      <Eyebrow>Private queue key</Eyebrow>
      <Text selectable style={{ fontFamily: fonts.headBold, fontSize: 22, lineHeight: 28, letterSpacing: 3, color: palette.tealDark }}>{ref.key}</Text>
      <Text style={type.caption}>Your token and this key together reopen your queue on another device. Nobody can open it with the token alone.</Text>
    </Card>}
    {st === 'completed' && <Card style={{ alignItems: 'center', gap: 14 }}>
      <Text accessibilityRole="header" style={type.h3}>{t.review ? 'Thanks for your review' : 'How was your visit?'}</Text>
      {t.review ? <Stars rating={t.review.rating} size={18}/> : <Btn label="Rate your visit" onPress={() => setReview(true)}/>}
      <Btn label="View visit history" variant="soft" onPress={() => router.navigate('/visits')}/>
    </Card>}
    {beforeService && <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
      <Btn label="Leave queue" variant="danger" size="sm" loading={busy === 'leave'} onPress={() => void run('leave', () => api.leave(ref), () => { toast('You left the queue.'); void refreshSalons(); })}/>
    </View>}
    <Card style={{ gap: 10 }}>
      <Eyebrow>Salon</Eyebrow>
      <Text style={type.label}>{t.salon.name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="pin" size="sm" color={palette.text}/><Text style={[type.small, { color: palette.text, flex: 1 }]}>{t.salon.address}</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="phone" size="sm" color={palette.text}/><Text style={[type.small, { color: palette.text }]}>{t.salon.phone}</Text></View>
      <Btn label="Directions in Google Maps" glyph="route" block onPress={() => void Linking.openURL(mapsUrl({ ...t.salon, name: t.salon.name }))}/>
    </Card>
    <StylePicker visible={picker} onClose={() => setPicker(false)} onPick={s => { setPicker(false); void run('style', () => api.setStyle(ref, s.id), () => toast(`Hairstyle updated to ${s.name}. Your barber has been informed.`, 'good')); }}/>
    <ReviewSheet visible={review} subtitle={`${t.salon.name} · ${t.service}`} onClose={() => setReview(false)} onSubmit={async (rating, comment) => {
      try { applyTicket(await api.review(ref, rating, comment)); setReview(false); toast('Thanks for your review!', 'good'); return true; }
      catch (e) { toast((e as Error).message); return false; }
    }}/>
  </Screen>;
}
