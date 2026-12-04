import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Avatar, avatarColor, Btn, Card, Chip, ChipRow, Eyebrow, Pill, Skeleton, useToast } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { PressableMotion } from '@/components/PressableMotion';
import { BackBtn, Disclaimer, LKR, SalonArt, Screen, Section, Stars, s } from '@/components/groomio/ui';
import { api, mediaUrl } from '@/lib/groomio/api';
import { mapsUrl, telUrl } from '@/lib/groomio/links';
import type { SalonDetail } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

export default function SalonProfile() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { setDraft, draft, isGuest, setBranch } = useGroomio();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [salon, setSalon] = useState<SalonDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api.salon(String(slug)).then(d => { setSalon(d); setError(null); }, e => setError(e instanceof Error && e.message.startsWith('That queue') ? 'This salon is not available.' : (e as Error).message));
  }, [slug]);
  useFocusEffect(load);
  useEffect(() => { setBranch(String(slug)); }, [slug, setBranch]);

  if (error) return <Screen><BackBtn/><Card style={{ alignItems: 'center', gap: 10 }}><Text style={[type.body, { textAlign: 'center' }]}>{error}</Text><Btn label="Try again" variant="soft" onPress={load}/></Card></Screen>;
  if (!salon) return <Screen><BackBtn/><Skeleton height={220} radius={18}/><Skeleton height={28} width="70%"/><Skeleton height={120} radius={18}/></Screen>;

  const slide = Math.min(width, 480) - 32;
  const join = (service?: string) => {
    const pick = salon.services.find(v => v.id === service) ?? salon.services[0];
    setDraft({ service: pick?.id ?? null, barber: draft.barber && salon.barbers.some(b => b.id === draft.barber) ? draft.barber : 'any' });
    router.push({ pathname: '/salon/[slug]/join', params: { slug: salon.slug } });
  };
  const copy = async () => { try { await Clipboard.setStringAsync(salon.phone); toast('Number copied'); } catch { toast(salon.phone); } };
  const photos = salon.photos.map(p => mediaUrl('branch-media', p)).filter((u): u is string => !!u);

  return <Screen testID="salon" footer={<View style={{ padding: 16, paddingTop: 8, backgroundColor: 'transparent' }}>
    <Btn label={salon.open ? 'Join the queue' : 'Closed right now'} size="lg" block disabled={!salon.open || !salon.services.length} onPress={() => join()} style={salon.open ? s.cta : undefined}/>
  </View>}>
    <BackBtn/>
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ borderRadius: 18, width: slide }} accessibilityLabel={`${salon.name} photos`}>
      {(photos.length ? photos : [0, 1, 2]).map((p, i) => <View key={i} style={{ width: slide, aspectRatio: 16 / 9, paddingRight: i < 2 ? 0 : 0 }}>
        {typeof p === 'string' ? <Image source={{ uri: p }} accessibilityLabel={salon.name} resizeMode="cover" style={{ width: '100%', height: '100%', borderRadius: 18 }}/> : <SalonArt hue={salon.hue} v={i} style={{ width: '100%', height: '100%', borderRadius: 18 }}/>}
      </View>)}
    </ScrollView>
    {!photos.length && <Text style={[type.caption, { marginTop: -8 }]}>Illustrative images. Swipe for more.</Text>}
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          {salon.logo && <Image source={{ uri: mediaUrl('branch-media', salon.logo) ?? undefined }} accessibilityIgnoresInvertColors style={{ width: 40, height: 40, borderRadius: 10 }}/>}
          <Text accessibilityRole="header" style={[type.title, { flex: 1 }]}>{salon.name}</Text>
        </View>
        <Pill label={salon.open ? 'Open' : 'Closed'} tone={salon.open ? 'ok' : 'grey'} dot/>
      </View>
      <Text style={type.small}>{salon.rating != null ? <Text><Text style={{ color: palette.star }}>★</Text> {salon.rating.toFixed(1)} ({salon.reviewCount} reviews) · </Text> : 'New · '}Open {salon.opensAt} – {salon.closesAt}</Text>
      {!!salon.description && <Text style={[type.small, { color: palette.text, marginTop: 6 }]}>{salon.description}</Text>}
    </View>
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="pin"/><Text style={[type.small, { color: palette.text, flex: 1 }]}>{salon.address}</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="phone"/><Text style={[type.label, { fontSize: 12, flex: 1 }]}>{salon.phone}</Text>
        <Btn label="Copy" glyph="copy" variant="soft" size="sm" onPress={() => void copy()}/>
        <Btn label="Call" variant="soft" size="sm" accessibilityLabel={`Call ${salon.name}`} onPress={() => void Linking.openURL(telUrl(salon.phone))}/>
      </View>
      <Btn label="Get directions in Google Maps" glyph="route" block onPress={() => void Linking.openURL(mapsUrl(salon))}/>
    </Card>
    <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View><Eyebrow>Queue at this salon</Eyebrow>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
          <Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: 28, lineHeight: 34, color: palette.tealDark }}>{salon.queue}</Text><Text style={type.small}>customers in the queue</Text>
        </View>
      </View>
      <Pill label={salon.open ? 'Live' : 'Closed'} tone={salon.open ? 'ok' : 'grey'}/>
    </Card>
    {salon.barbers.length > 0 && <Section title="Barbers">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 6 }}>
        {salon.barbers.map((b, i) => <Card key={b.id} style={{ width: 104, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8, gap: 2 }}>
          <View style={{ marginBottom: 4 }}><Avatar name={b.name} color={avatarColor(i)} status={b.status}/></View>
          <Text style={[type.label, { fontSize: 12 }]} numberOfLines={1}>{b.name.split(' ')[0] ?? b.name}</Text>
          <Text style={type.caption}>{b.status === 'available' ? 'Available' : b.status === 'break' ? 'On break' : 'Off today'}</Text>
          {b.rating != null && <Text style={[type.caption, { fontFamily: fonts.bold, color: palette.text }]}><Text style={{ color: palette.star }}>★</Text> {b.rating.toFixed(1)}</Text>}
        </Card>)}
      </ScrollView>
    </Section>}
    <Section title="Services">
      <View style={{ gap: 8 }}>
        {salon.services.length ? salon.services.map(v => <PressableMotion key={v.id} accessibilityRole="button" accessibilityLabel={`${v.name}, from ${LKR(v.price)}`} disabled={!salon.open} onPress={() => join(v.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1.5, borderColor: palette.line, borderRadius: 14, backgroundColor: palette.white }}>
          <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: palette.tealLight, alignItems: 'center', justifyContent: 'center' }}><Icon name={v.icon} color={palette.tealDark}/></View>
          <Text style={[type.label, { flex: 1 }]}>{v.name}</Text>
          <View style={{ alignItems: 'flex-end' }}><Text style={type.caption}>From</Text><Text style={[type.label, { color: palette.tealDark }]}>{LKR(v.price)}</Text></View>
        </PressableMotion>) : <Text style={type.small}>No services listed yet.</Text>}
      </View>
      <Disclaimer/>
    </Section>
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><Text style={type.label}>Choose a hairstyle</Text><Text style={type.caption}>Browse the catalogue and show your barber what you want.</Text></View>
      <Btn label="Browse" variant="soft" size="sm" onPress={() => router.navigate('/styles')}/>
    </Card>
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><Text style={type.label}>Book an appointment</Text><Text style={type.caption}>{isGuest ? 'Create an account to request a time with this salon.' : 'Request a date and time. The salon confirms it.'}</Text></View>
      <Btn label="Request" glyph="calendar" variant="soft" size="sm" onPress={() => router.push({ pathname: '/salon/[slug]/appointment', params: { slug: salon.slug } })}/>
    </Card>
    {salon.siblings.length > 0 && <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={type.h3}>Other {salon.business} salons</Text>
      <ChipRow>{salon.siblings.map(b => <Chip key={b.slug} label={b.branch.replace(/\s+Branch$/, '')} onPress={() => router.replace({ pathname: '/salon/[slug]', params: { slug: b.slug } })}/>)}</ChipRow>
    </View>}
    {salon.reviewList.length > 0 && <Section title="Reviews">
      <View style={{ gap: 8 }}>{salon.reviewList.map((r, i) => <Card key={i} flat>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={type.label}>{r.name}</Text><Stars rating={r.rating}/></View>
        {!!r.comment && <Text style={[type.small, { marginTop: 4 }]}>{r.comment}</Text>}
      </Card>)}</View>
    </Section>}
  </Screen>;
}
