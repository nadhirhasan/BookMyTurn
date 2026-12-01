import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Eyebrow, Note, Skeleton, useToast } from '@/components/kit';
import { BackBtn, Gallery, Screen } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import { useGroomio } from '@/providers/GroomioProvider';
import { palette, type } from '@/theme';

export default function StyleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { styleById, categoryName, favourites, toggleFavourite, isGuest, ticket, ticketRef, applyTicket, setDraft, branch, catalogue } = useGroomio();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const style = styleById(String(id));
  if (!style) return <Screen><BackBtn/>{catalogue ? <Card><Text style={type.body}>This hairstyle is no longer in the catalogue.</Text></Card> : <Skeleton height={400} radius={18}/>}</Screen>;
  const fav = favourites.includes(style.id);
  const canAttach = !!ticket && !!ticketRef && (ticket.status === 'not_arrived' || ticket.status === 'arrived' || ticket.status === 'waiting');

  const use = async () => {
    if (canAttach) {
      setBusy(true);
      try { applyTicket(await api.setStyle(ticketRef!, style.id)); toast(`Hairstyle updated to ${style.name}. Your barber has been informed.`, 'good'); router.navigate('/queue'); }
      catch (e) { toast((e as Error).message); }
      setBusy(false);
      return;
    }
    setDraft({ style: style.id });
    toast(`${style.name} selected.`, 'good');
    if (branch) router.push({ pathname: '/salon/[slug]/join', params: { slug: branch } }); else router.navigate('/');
  };

  return <Screen testID="style">
    <BackBtn/>
    <View><Eyebrow>{categoryName(style.category)}</Eyebrow><Text accessibilityRole="header" style={[type.title, { fontSize: 24, lineHeight: 30, marginTop: 2 }]}>{style.name}</Text></View>
    <Gallery style={style}/>
    {!!style.description && <Text style={type.body}>{style.description}</Text>}
    {!!style.how && <Card flat><Eyebrow>Styling instructions</Eyebrow><Text style={[type.small, { color: palette.text, marginTop: 4 }]}>{style.how}</Text></Card>}
    {!style.images.length && <Note glyph="image">Photographs for this style have not been added yet.</Note>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Btn label={canAttach ? 'Use for my queue' : 'Select this hairstyle'} loading={busy} onPress={() => void use()} style={{ flex: 1, minWidth: 180 }}/>
      <Btn label={fav ? 'Saved' : 'Save favourite'} glyph="heart" variant={fav ? 'primary' : 'ghost'} onPress={() => void toggleFavourite(style.id)}/>
    </View>
    {isGuest && <Text style={type.caption}>Favourites are kept for this session only. Create an account to keep them.</Text>}
  </Screen>;
}
