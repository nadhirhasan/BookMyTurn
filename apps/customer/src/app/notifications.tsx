import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Pill, Skeleton } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { BackBtn, Screen, fmtTime } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import type { AppNotification } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { palette, type } from '@/theme';

export default function Notifications() {
  const { tickets, markRead } = useGroomio();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => { api.notifications(tickets).then(l => { setList(l); setError(null); markRead(); }, e => setError((e as Error).message)); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Screen testID="notifications">
    <BackBtn/>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text accessibilityRole="header" style={type.section}>Notifications</Text><Pill label="In app" tone="sim"/></View>
    {error ? <Card style={{ alignItems: 'center', gap: 10 }}><Text style={type.body}>{error}</Text><Btn label="Try again" variant="soft" onPress={load}/></Card>
      : !list ? <Skeleton height={64}/>
      : !list.length ? <Card><Text style={[type.body, { color: palette.text2, textAlign: 'center' }]}>No notifications yet. Join a queue to receive turn alerts.</Text></Card>
      : list.map(n => <View key={n.id} style={{ flexDirection: 'row', gap: 10, padding: 12, borderWidth: 1, borderRadius: 14, borderColor: n.read ? palette.line : palette.teal, backgroundColor: n.read ? palette.white : palette.tealLight }}>
        <Icon name="bell" color={palette.text}/>
        <View style={{ flex: 1 }}><Text style={[type.label, { fontSize: 12 }]}>{n.message}</Text><Text style={type.caption}>{fmtTime(n.at)}</Text></View>
      </View>)}
  </Screen>;
}
