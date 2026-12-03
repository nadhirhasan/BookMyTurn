import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text, TextInput, View } from 'react-native';
import { Btn, Card, Chip, ChipRow, Eyebrow, Skeleton, useToast } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { PressableMotion } from '@/components/PressableMotion';
import { BackBtn, MiniStyle, Screen, StylePicker, s as ui } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import { pickReferencePhoto } from '@/lib/groomio/photo';
import type { SalonDetail } from '@/lib/groomio/types';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

function Step({ n, title, optional, children }: { n: number; title: string; optional?: boolean; children: React.ReactNode }) {
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={type.h3}>{n}. {title}{optional && <Text style={[type.caption, { fontFamily: fonts.medium }]}> (optional)</Text>}</Text>
    {children}
  </View>;
}
const Row = ({ k, v }: { k: string; v: string }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
  <Text style={[type.body, { color: palette.text2 }]}>{k}</Text><Text style={[type.label, { textAlign: 'right', flexShrink: 1 }]}>{v}</Text>
</View>;

export default function JoinQueue() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { draft, setDraft, resetDraft, styleById, categoryName, isGuest, profile, adoptTicket, refreshSalons } = useGroomio();
  const toast = useToast();
  const [salon, setSalon] = useState<SalonDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.salon(String(slug)).then(setSalon, e => setError((e as Error).message)); }, [slug]);

  if (error) return <Screen><BackBtn/><Card><Text style={type.body}>{error}</Text></Card></Screen>;
  if (!salon) return <Screen><BackBtn/><Skeleton height={40} width="60%"/><Skeleton height={240} radius={18}/></Screen>;

  const service = salon.services.find(v => v.id === draft.service) ?? salon.services[0];
  const barbers = salon.barbers.filter(b => b.status !== 'off');
  const barberName = draft.barber === 'any' ? 'Any barber' : barbers.find(b => b.id === draft.barber)?.name ?? 'Any barber';
  const style = styleById(draft.style);

  const addPhoto = async () => {
    try { const p = await pickReferencePhoto(); if (p) setDraft({ photo: p }); }
    catch { toast('That photo could not be used. Choose another photo.'); }
  };
  const join = async () => {
    if (!service) return;
    setBusy(true);
    try {
      const name = draft.name.trim() || (isGuest ? 'Guest Customer' : profile?.name ?? '');
      const r = await api.join({ branch: salon.slug, service: service.id, barber: barbers.some(b => b.id === draft.barber) ? draft.barber : 'any', style: draft.style, notes: draft.notes.trim(), name,
        photo: draft.photo ? { mime: draft.photo.mime, data: draft.photo.data } : null });
      adoptTicket(r.ticket, r.key);
      resetDraft();
      void refreshSalons();
      toast(`You're in. Your queue code is ${r.ticket.token}.`, 'good');
      router.dismissTo('/queue');
    } catch (e) { toast((e as Error).message); setBusy(false); }
  };

  return <Screen testID="join">
    <BackBtn/>
    <View><Eyebrow>Join queue</Eyebrow><Text accessibilityRole="header" style={type.title}>{salon.name}</Text><Text style={[type.caption, { marginTop: 2 }]}>Your queue token will belong to this salon.</Text></View>
    <Step n={1} title="Choose a service">
      <View style={{ gap: 8 }}>{salon.services.map(v => { const on = service?.id === v.id; return <PressableMotion key={v.id} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={v.name} onPress={() => setDraft({ service: v.id })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1.5, borderRadius: 14, borderColor: on ? palette.teal : palette.line, backgroundColor: on ? palette.tealLight : palette.white }}>
        <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: on ? palette.teal : palette.tealLight, alignItems: 'center', justifyContent: 'center' }}><Icon name={v.icon} color={on ? '#fff' : palette.tealDark}/></View>
        <Text style={[type.label, { flex: 1 }]}>{v.name}</Text>{on && <Icon name="check" color={palette.text}/>}
      </PressableMotion>; })}</View>
    </Step>
    <Step n={2} title="Preferred barber" optional>
      <ChipRow wrap><Chip label="Any available" on={draft.barber === 'any'} onPress={() => setDraft({ barber: 'any' })}/>
        {barbers.map(b => <Chip key={b.id} label={`${b.name.split(' ')[0] ?? b.name}${b.status === 'break' ? ' (break)' : ''}`} on={draft.barber === b.id} onPress={() => setDraft({ barber: b.id })}/>)}</ChipRow>
    </Step>
    <Step n={3} title="Hairstyle" optional>
      {style ? <MiniStyle style={style} subtitle={categoryName(style.category)} right={<View style={{ flexDirection: 'row', gap: 6 }}>
        <Btn label="Change" variant="soft" size="sm" onPress={() => setPicker(true)}/>
        <Btn label="" glyph="x" variant="danger" size="sm" accessibilityLabel="Remove style" onPress={() => setDraft({ style: null })}/>
      </View>}/> : <PressableMotion accessibilityRole="button" accessibilityLabel="Choose from the hairstyle catalogue" onPress={() => setPicker(true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
        <Icon name="scissors" size="lg" color={palette.text}/><View style={{ flex: 1 }}><Text style={type.label}>Choose from the hairstyle catalogue</Text><Text style={type.caption}>Your barber will see every angle of the style.</Text></View>
      </PressableMotion>}
    </Step>
    <Step n={4} title="Your own photo" optional>
      <PressableMotion accessibilityRole="button" accessibilityLabel={draft.photo ? 'Replace your photo' : 'Attach a photo'} onPress={() => void addPhoto()}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.steelLight, borderRadius: 14, padding: 12, backgroundColor: palette.white }}>
        {draft.photo ? <Image source={{ uri: draft.photo.uri }} accessibilityLabel="Your photo" style={{ width: 52, height: 52, borderRadius: 12 }}/> : <Icon name="upload" size="lg" color={palette.text}/>}
        <View style={{ flex: 1 }}><Text style={[type.label, { fontSize: 12 }]}>{draft.photo ? 'Photo attached' : 'Attach a photo'}</Text>
          <Text style={type.caption}>{draft.photo ? 'Shown to your barber. Tap to replace.' : 'A reference or your current look. Only your barber sees it.'}</Text></View>
      </PressableMotion>
    </Step>
    <Step n={5} title="Special instructions" optional>
      <TextInput accessibilityLabel="Special instructions" value={draft.notes} onChangeText={t => setDraft({ notes: t })} multiline maxLength={160} placeholder="e.g. Keep the top longer, sensitive skin" placeholderTextColor={palette.text2} style={[ui.textarea, { minHeight: 64 }]}/>
    </Step>
    <Step n={6} title="Your name" optional={isGuest}>
      <TextInput accessibilityLabel="Your name" value={draft.name || (isGuest ? '' : profile?.name ?? '')} onChangeText={t => setDraft({ name: t })} maxLength={30} autoComplete="off" placeholder={isGuest ? 'Guest Customer' : profile?.name || 'Your name'} placeholderTextColor={palette.text2}
        style={[ui.textarea, { minHeight: 46 }]}/>
    </Step>
    <Card flat style={{ gap: 6, backgroundColor: palette.tealLight, borderColor: palette.tealBorder }}>
      <Eyebrow>Confirm your details</Eyebrow>
      <Row k="Salon" v={salon.name}/><Row k="Service" v={service?.name ?? ''}/><Row k="Barber" v={barberName}/>
      <Row k="Hairstyle" v={style?.name ?? 'Not selected'}/><Row k="Customers ahead" v={String(salon.queue)}/>
    </Card>
    <Card flat style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon name="clock" size="lg" color={palette.text}/>
      <Text style={[type.small, { color: palette.text, flex: 1 }]}><Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>You must arrive within {salon.arrivalWindow} minutes</Text> of joining. You will get a private 6-digit code to show the barber when you arrive.</Text>
    </Card>
    <Btn label={busy ? 'Generating your queue code…' : 'Confirm and join queue'} size="lg" block loading={busy} disabled={!service || !salon.open} onPress={() => void join()}/>
    {!salon.open && <Text style={[type.caption, { textAlign: 'center' }]}>This salon is closed right now.</Text>}
    <StylePicker visible={picker} onClose={() => setPicker(false)} onPick={st => { setDraft({ style: st.id }); setPicker(false); toast(`${st.name} selected.`, 'good'); }}/>
  </Screen>;
}
