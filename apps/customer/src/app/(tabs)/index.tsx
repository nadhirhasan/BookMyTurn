import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Text, TextInput, View } from 'react-native';
import { Btn, Card, Chip, ChipRow, Pill, Skeleton } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { CTop, Hello, SalonArt, Screen, StyleChip, s } from '@/components/groomio/ui';
import { mediaUrl } from '@/lib/groomio/api';
import { countdownText, useCountdown } from '@/lib/groomio/time';
import { isActive, type Salon } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

type Filter = 'all' | 'open' | 'short' | 'top';
const FILTERS: [Filter, string][] = [['all', 'All'], ['open', 'Open now'], ['short', 'Shortest queue'], ['top', 'Top rated']];

export function matches(salon: Salon, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = `${salon.name} ${salon.area} ${salon.address} ${salon.services.map(v => v.name).join(' ')}`.toLowerCase();
  return q.split(/\s+/).every(w => hay.includes(w));
}

export function SalonRow({ salon }: { salon: Salon }) {
  const photo = mediaUrl('branch-media', salon.photos[0]);
  return <Card onPress={() => router.push({ pathname: '/salon/[slug]', params: { slug: salon.slug } })} accessibilityLabel={`${salon.name}, ${salon.open ? 'open' : 'closed'}, ${salon.queue} in queue`} style={{ flexDirection: 'row', gap: 12 }}>
    <View style={{ width: 96, height: 96, borderRadius: 14, overflow: 'hidden' }}>
      {photo ? <Image source={{ uri: photo }} accessibilityLabel={salon.name} style={{ width: '100%', height: '100%' }} resizeMode="cover"/> : <SalonArt hue={salon.hue} style={{ width: '100%', height: '100%' }}/>}
    </View>
    <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
      <Text style={type.h3}>{salon.name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name="pin" size="sm" color={palette.text2}/><Text style={type.small} numberOfLines={1}>{salon.area}</Text></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {salon.rating != null ? <Text style={[type.label, { fontSize: 12 }]}><Text style={{ color: palette.star }}>★</Text> {salon.rating.toFixed(1)}</Text> : <Pill label="New"/>}
        {salon.reviewCount > 0 && <Text style={type.caption}>({salon.reviewCount})</Text>}
        <Pill label={salon.open ? 'Open' : 'Closed'} tone={salon.open ? 'ok' : 'grey'}/>
      </View>
      <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 11, color: palette.tealDark }}>{salon.open ? `${salon.queue} in queue` : `Opens ${salon.opensAt}`}</Text>
    </View>
  </Card>;
}

export default function Home() {
  const { profile, isGuest, salons, salonsError, refreshSalons, ticket, draft, setDraft, styleById } = useGroomio();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const left = useCountdown(ticket);
  const h = new Date().getHours();
  const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = profile?.name?.trim().split(/\s+/)[0];
  const picked = styleById(draft.style);

  let list = (salons ?? []).filter(b => matches(b, query));
  if (filter === 'open') list = list.filter(b => b.open);
  if (filter === 'short') list = [...list].sort((a, b) => a.queue - b.queue);
  if (filter === 'top') list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

  return <Screen tabs testID="home">
    <CTop title="Explore salons"/>
    <Hello>
      <Text accessibilityRole="header" style={type.hero}>{greeting}{!isGuest && first ? `, ${first}` : ''}</Text>
      <Text style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: '#fff', opacity: 0.85 }}>Pick the salon you&apos;ll visit and join its queue from anywhere.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 12, marginTop: 14 }}>
        <Icon name="search" color={palette.steel}/>
        <TextInput accessibilityLabel="Search salons, areas or services" placeholder="Search salons, areas or services" placeholderTextColor={palette.text2} value={query} onChangeText={setQuery}
          autoCorrect={false} returnKeyType="search" style={{ flex: 1, paddingVertical: 12, fontFamily: fonts.medium, fontSize: 14, color: palette.text, outlineStyle: 'none' } as object}/>
      </View>
    </Hello>
    {picked && <Card flat style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: palette.teal, backgroundColor: palette.tealLight }}>
      <StyleChip style={picked}/><Text style={[type.caption, { flex: 1 }]}>Selected for your next queue. Choose a salon to attach it.</Text>
      <Btn label="Clear" variant="soft" size="sm" onPress={() => setDraft({ style: null })}/>
    </Card>}
    {ticket && isActive(ticket.status) && <Card onPress={() => router.navigate('/queue')} accessibilityLabel="Open your queue" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: palette.teal, backgroundColor: palette.tealLight }}>
      <Text style={[s.codeTag, { backgroundColor: '#fff' }]}>{ticket.token}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.label}>{ticket.status === 'not_arrived' ? `${countdownText(left)} left to arrive` : 'You are checked in'} · {ticket.salon.name}</Text>
        <Text style={type.caption}>Tap to open your queue</Text>
      </View>
      <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="back" color={palette.text}/></View>
    </Card>}
    <ChipRow>{FILTERS.map(([v, l]) => <Chip key={v} label={l} on={filter === v} onPress={() => setFilter(v)}/>)}</ChipRow>
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={type.section}>Explore salons</Text>
      {salonsError ? <Card style={{ alignItems: 'center', gap: 10 }}><Text style={[type.body, { textAlign: 'center' }]}>{salonsError}</Text><Btn label="Try again" variant="soft" onPress={() => void refreshSalons()}/></Card>
        : !salons ? [0, 1, 2].map(i => <Skeleton key={i} height={128} radius={18}/>)
        : !salons.length ? <Card style={{ alignItems: 'center', gap: 6 }}><Text style={type.label}>No salons are live yet</Text><Text style={[type.small, { textAlign: 'center' }]}>Salons appear here after they register and are approved.</Text></Card>
        : list.length ? list.map(b => <SalonRow key={b.id} salon={b}/>)
        : <Card><Text style={[type.body, { color: palette.text2, textAlign: 'center' }]}>No salons match your search.</Text></Card>}
    </View>
  </Screen>;
}
