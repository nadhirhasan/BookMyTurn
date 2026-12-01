import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Btn, Card, Chip, ChipRow, Eyebrow, Note, Skeleton, useToast } from '@/components/kit';
import { BackBtn, Screen, s as ui } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import type { SalonDetail } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { palette, type } from '@/theme';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function RequestAppointment() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { isGuest, exit } = useGroomio();
  const toast = useToast();
  const [salon, setSalon] = useState<SalonDetail | null>(null);
  const [service, setService] = useState<string | null>(null);
  const [barber, setBarber] = useState<string | null>(null);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; }), []);
  const [day, setDay] = useState(() => ymd(new Date()));
  const [found, setFound] = useState<{ key: string; slots: string[] } | null>(null);
  const [picked, setTime] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.salon(String(slug)).then(d => { setSalon(d); setService(d.services[0]?.id ?? null); }, e => toast((e as Error).message)); }, [slug, toast]);
  const query = `${service}|${barber}|${day}`;
  useEffect(() => {
    if (!salon || !service || isGuest) return;
    let live = true;
    api.slots(salon.slug, service, barber, day).then(list => { if (live) setFound({ key: query, slots: list }); },
      e => { if (live) { setFound({ key: query, slots: [] }); toast((e as Error).message); } });
    return () => { live = false; };
  }, [salon, service, barber, day, isGuest, toast, query]);
  const slots = found?.key === query ? found.slots : null;
  const time = picked && slots?.includes(picked) ? picked : null;

  if (isGuest) return <Screen><BackBtn/><Card style={{ gap: 14, backgroundColor: palette.tealLight, borderColor: palette.tealBorder }}>
    <Text style={type.label}>Create a free account to request appointments</Text>
    <Text style={type.small}>Appointments need an account so the salon can reply to you. You can still join the queue as a guest.</Text>
    <Btn label="Create account" onPress={() => void exit('register')}/>
  </Card></Screen>;
  if (!salon) return <Screen><BackBtn/><Skeleton height={300} radius={18}/></Screen>;

  const submit = async () => {
    if (!service || !time) { toast('Choose a time first.'); return; }
    setBusy(true);
    try { await api.book({ branch: salon.slug, service, barber, date: day, time, notes: notes.trim() }); toast('Request sent. The salon will confirm it.', 'good'); router.replace('/appointments'); }
    catch (e) { toast((e as Error).message); setBusy(false); }
  };

  return <Screen testID="appointment">
    <BackBtn/>
    <View><Eyebrow>Request an appointment</Eyebrow><Text accessibilityRole="header" style={type.title}>{salon.name}</Text></View>
    <Note glyph="calendar">This is a request, not a confirmed booking. The salon accepts or declines it, and you will see the reply in Appointments.</Note>
    <View style={{ gap: 8 }}><Text style={type.h3}>Service</Text><ChipRow wrap>{salon.services.map(v => <Chip key={v.id} label={v.name} on={service === v.id} onPress={() => setService(v.id)}/>)}</ChipRow></View>
    <View style={{ gap: 8 }}><Text style={type.h3}>Barber <Text style={type.caption}>(optional)</Text></Text>
      <ChipRow wrap><Chip label="Any available" on={!barber} onPress={() => setBarber(null)}/>{salon.barbers.filter(b => b.status !== 'off').map(b => <Chip key={b.id} label={b.name.split(' ')[0] ?? b.name} on={barber === b.id} onPress={() => setBarber(b.id)}/>)}</ChipRow></View>
    <View style={{ gap: 8 }}><Text style={type.h3}>Day</Text>
      <ChipRow>{days.map(d => <Chip key={ymd(d)} label={d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} on={day === ymd(d)} onPress={() => setDay(ymd(d))}/>)}</ChipRow></View>
    <View style={{ gap: 8 }}><Text style={type.h3}>Time</Text>
      {!slots ? <Skeleton height={40}/> : slots.length ? <ChipRow wrap>{slots.map(t => <Chip key={t} label={t} on={time === t} onPress={() => setTime(t)}/>)}</ChipRow>
        : <Text style={type.small}>No times left on this day. Choose another day.</Text>}</View>
    <View style={{ gap: 8 }}><Text style={type.h3}>Notes <Text style={type.caption}>(optional)</Text></Text>
      <TextInput accessibilityLabel="Notes" value={notes} onChangeText={setNotes} maxLength={160} multiline placeholder="e.g. First visit, prefer a quiet chair" placeholderTextColor={palette.text2} style={[ui.textarea, { minHeight: 64 }]}/></View>
    <Btn label="Send request" size="lg" block loading={busy} disabled={!time} onPress={() => void submit()}/>
  </Screen>;
}
