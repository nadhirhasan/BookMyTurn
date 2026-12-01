import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Pill, Skeleton, useToast } from '@/components/kit';
import { BackBtn, Screen } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import type { Appointment } from '@/lib/groomio/types';
import { palette, type } from '@/theme';

const STATUS: Record<Appointment['status'], [string, 'teal' | 'ok' | 'warn' | 'bad' | 'grey']> = {
  requested: ['Waiting for the salon', 'warn'], accepted: ['Confirmed', 'ok'], rejected: ['Declined', 'bad'],
  cancelled: ['Cancelled', 'grey'], completed: ['Completed', 'teal'], no_show: ['Missed', 'grey'],
};

export default function Appointments() {
  const toast = useToast();
  const [list, setList] = useState<Appointment[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  useEffect(() => { api.appointments().then(setList, e => { setList([]); toast((e as Error).message); }); }, [toast]);
  const cancel = async (id: string) => {
    setBusy(id);
    try { setList(await api.cancelAppointment(id)); toast('Appointment cancelled.'); } catch (e) { toast((e as Error).message); }
    setBusy(null);
  };
  return <Screen testID="appointments">
    <BackBtn/>
    <Text accessibilityRole="header" style={type.section}>Appointments</Text>
    {!list ? <Skeleton height={110} radius={18}/> : !list.length ? <Card style={{ alignItems: 'center', gap: 10 }}>
      <Text style={[type.body, { color: palette.text2, textAlign: 'center' }]}>No appointment requests yet. Open a salon and choose Book an appointment.</Text>
      <Btn label="Find a salon" variant="soft" onPress={() => router.navigate('/')}/>
    </Card> : list.map(a => {
      const [label, tone] = STATUS[a.status];
      const upcoming = (a.status === 'requested' || a.status === 'accepted') && Date.parse(a.startsAt) > now;
      return <Card key={a.id} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><Text style={[type.label, { flex: 1 }]}>{a.service}</Text><Pill label={label} tone={tone}/></View>
        <Text style={type.small}>{a.salon}{a.barber ? ` · ${a.barber}` : ''}</Text>
        <Text style={[type.label, { color: palette.tealDark }]}>{new Date(a.startsAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
        {!!a.notes && <Text style={type.caption}>{a.notes}</Text>}
        {upcoming && <Btn label="Cancel request" variant="danger" size="sm" style={{ alignSelf: 'flex-start' }} loading={busy === a.id} onPress={() => void cancel(a.id)}/>}
      </Card>;
    })}
  </Screen>;
}
