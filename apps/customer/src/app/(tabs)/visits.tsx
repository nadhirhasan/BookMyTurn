import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Note, Skeleton, useToast } from '@/components/kit';
import { CTop, LKR, ReviewSheet, Screen, Stars, StyleChip, s } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import type { Visit } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

export default function Visits() {
  const { tickets, isGuest } = useGroomio();
  const toast = useToast();
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rate, setRate] = useState<Visit | null>(null);
  const load = useCallback(() => { api.visits(tickets).then(v => { setVisits(v); setError(null); }, e => setError((e as Error).message)); }, [tickets]);
  useFocusEffect(load);

  const price = (label: string, v: number | null) => <View style={{ flex: 1, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 10.5, letterSpacing: 0.6, textTransform: 'uppercase', color: palette.steel }}>{label}</Text>
    <Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: 18, lineHeight: 24, color: palette.okInk, marginTop: 2 }}>{LKR(v)}</Text>
  </View>;

  return <Screen tabs testID="visits">
    <CTop title="Visit history"/>
    {isGuest && <Note glyph="user">Guests only see visits from this device. Create an account to keep a long-term visit history.</Note>}
    {error ? <Card style={{ alignItems: 'center', gap: 10 }}><Text style={type.body}>{error}</Text><Btn label="Try again" variant="soft" onPress={load}/></Card>
      : !visits ? <Skeleton height={160} radius={18}/>
      : !visits.length ? <Card><Text style={[type.body, { color: palette.text2, textAlign: 'center' }]}>No completed visits yet. Join a queue to get started.</Text></Card>
      : visits.map(v => <Card key={v.id} style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Text style={type.label}>{v.service}</Text>
            <Text style={type.caption}>{v.salon} · {new Date(v.completedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</Text></View>
          <Text style={s.codeTag}>{v.token}</Text>
        </View>
        {v.hairstyle && <StyleChip style={v.hairstyle}/>}
        <View style={{ flexDirection: 'row', gap: 8 }}>{price('Final price', v.agreed)}{price('Amount paid', v.collected ?? v.agreed)}</View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {v.review ? <Stars rating={v.review.rating}/> : <Btn label="Rate this visit" size="sm" onPress={() => setRate(v)}/>}
          <Text style={type.caption}>Barber: {v.barber}</Text>
        </View>
      </Card>)}
    <ReviewSheet visible={!!rate} subtitle={rate ? `${rate.salon} · ${rate.service}` : ''} onClose={() => setRate(null)} onSubmit={async (rating, comment) => {
      const t = tickets.find(x => x.id === rate?.id) ?? { id: rate!.id, key: '', token: rate!.token };
      try { await api.review(t, rating, comment); setRate(null); toast('Thanks for your review!', 'good'); load(); return true; }
      catch (e) { toast((e as Error).message); return false; }
    }}/>
  </Screen>;
}
