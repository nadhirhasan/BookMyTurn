import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Btn, Card, Skeleton } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { CategoryChips, CTop, Screen, StyleGrid } from '@/components/groomio/ui';
import { useGroomio } from '@/providers/GroomioProvider';
import { fonts, palette, type } from '@/theme';

export default function Styles() {
  const { catalogue, catalogueError, refreshCatalogue, favourites, isGuest } = useGroomio();
  const [cat, setCat] = useState('all');
  const [favOnly, setFavOnly] = useState(false);
  let list = catalogue?.styles ?? [];
  if (favOnly) list = list.filter(s => favourites.includes(s.id));
  if (cat !== 'all') list = list.filter(s => s.category === cat);
  return <Screen tabs testID="styles">
    <CTop title="Hairstyles"/>
    {isGuest && <Text style={type.caption}>Favourites are kept for this session only. Create an account to keep them.</Text>}
    <CategoryChips value={cat} onChange={setCat} lead={<Pressable accessibilityRole="button" accessibilityState={{ selected: favOnly }} accessibilityLabel="Favourites" onPress={() => setFavOnly(v => !v)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, borderWidth: 1.5, borderRadius: 99, paddingHorizontal: 13, borderColor: favOnly ? palette.teal : palette.line, backgroundColor: favOnly ? palette.teal : palette.white }}>
      <Icon name="heart" size="sm" color={favOnly ? '#fff' : palette.steel}/><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 12.5, color: favOnly ? '#fff' : palette.steel }}>Favourites</Text>
    </Pressable>}/>
    {catalogueError ? <Card style={{ alignItems: 'center', gap: 10 }}><Text style={type.body}>{catalogueError}</Text><Btn label="Try again" variant="soft" onPress={() => void refreshCatalogue()}/></Card>
      : !catalogue ? <View style={{ flexDirection: 'row', gap: 12 }}><Skeleton height={230} style={{ flex: 1 }}/><Skeleton height={230} style={{ flex: 1 }}/></View>
      : <StyleGrid styles={list} onPick={s => router.push({ pathname: '/style/[id]', params: { id: s.id } })} empty="Nothing here yet. Tap the heart on a style to save it."/>}
  </Screen>;
}
