import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Avatar, Btn, Card, Field, Sheet, useToast } from '@/components/kit';
import { CTop, MiniStyle, Screen, Stars } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import type { ProfileSummary } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

export default function Profile() {
  const { profile, isGuest, favourites, styleById, categoryName, tickets, exit, refreshState } = useGroomio();
  const toast = useToast();
  const [summary, setSummary] = useState<ProfileSummary | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  useFocusEffect(useCallback(() => { api.profile(tickets).then(setSummary, () => setSummary({ visits: 0, reviews: [] })); }, [tickets]));
  const display = isGuest ? 'Guest Customer' : profile?.name || 'Customer';
  const contact = isGuest ? 'Browsing as a guest' : [profile?.phone, profile?.email].filter(Boolean).join(' · ');
  const stat = (n: number, label: string) => <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: 22, lineHeight: 28, color: palette.tealDark }}>{n}</Text>
    <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 11, color: palette.text2 }}>{label}</Text>
  </View>;
  const save = async () => {
    setSaving(true);
    try { await api.updateProfile(name, phone); await refreshState(); setEditing(false); toast('Profile updated.', 'good'); }
    catch (e) { toast((e as Error).message); }
    setSaving(false);
  };

  return <Screen tabs testID="profile">
    <CTop title="Profile"/>
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Avatar name={display} color={palette.teal} letters={1}/>
      <View style={{ flex: 1, minWidth: 0 }}><Text style={type.h3}>{display}</Text><Text style={type.caption} numberOfLines={1}>{contact}</Text></View>
      {!isGuest && <Btn label="Edit" variant="soft" size="sm" onPress={() => { setName(profile?.name ?? ''); setPhone(profile?.phone ?? ''); setEditing(true); }}/>}
    </Card>
    {isGuest && <Card style={{ backgroundColor: palette.tealLight, borderColor: palette.tealBorder, gap: 14 }}>
      <Text style={type.label}>Create a free account</Text>
      <Text style={type.small}>Keep your favourite hairstyles, visit history and reviews across devices. Guests can still join queues any time.</Text>
      <Btn label="Create account" onPress={() => void exit('register')}/>
    </Card>}
    <View style={{ flexDirection: 'row', gap: 10 }}>{stat(summary?.visits ?? 0, 'Visits')}{stat(favourites.length, 'Favourite styles')}{stat(summary?.reviews.length ?? 0, 'Reviews')}</View>
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text accessibilityRole="header" style={type.h3}>Favourite hairstyles</Text><Btn label="Browse" variant="soft" size="sm" onPress={() => router.navigate('/styles')}/></View>
      {favourites.length ? <View style={{ gap: 8 }}>{favourites.map(id => { const st = styleById(id); return st ? <MiniStyle key={id} style={st} subtitle={categoryName(st.category)} onPress={() => router.push({ pathname: '/style/[id]', params: { id } })}/> : null; })}</View>
        : <Text style={type.small}>None saved yet.</Text>}
    </Card>
    <Card style={{ gap: 14 }}>
      <Text accessibilityRole="header" style={type.h3}>My reviews</Text>
      {summary?.reviews.length ? summary.reviews.map((r, i) => <Card key={i} flat>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><Text style={[type.label, { fontSize: 12, flex: 1 }]}>{r.salon}</Text><Stars rating={r.rating}/></View>
        <Text style={type.small}>{r.comment || 'No comment'}</Text>
      </Card>) : <Text style={type.small}>Complete a visit to leave a review.</Text>}
    </Card>
    {!isGuest && <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><Text style={type.label}>Appointments</Text><Text style={type.caption}>Requests you have sent to salons and their replies.</Text></View>
      <Btn label="Open" glyph="calendar" variant="soft" size="sm" onPress={() => router.push('/appointments')}/>
    </Card>}
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><Text style={type.label}>Scan a salon QR code</Text><Text style={type.caption}>Open a salon&apos;s page from the code at its door or desk.</Text></View>
      <Btn label="Scan" glyph="qr" variant="soft" size="sm" onPress={() => router.push('/scan')}/>
    </Card>
    <Btn label={isGuest ? 'Exit guest mode' : 'Log out'} glyph="logout" variant="danger" block onPress={() => void exit()}/>
    <Sheet visible={editing} title="Edit profile" onClose={() => setEditing(false)}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={40} autoComplete="name"/>
      <Field label="Mobile number" optional value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={20}/>
      <Btn label="Save" block loading={saving} onPress={() => void save()}/>
    </Sheet>
  </Screen>;
}
