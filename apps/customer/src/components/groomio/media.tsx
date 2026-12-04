// Hairstyle photo tile and angle gallery, shared by the Customer and Business apps.
// Only relative imports (plus the shared theme), so either app can use them.
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from '../Icon';
import { mediaUrl } from '../../lib/groomio/media';
import type { Hairstyle, StyleRef } from '../../lib/groomio/types';
import { fonts, palette } from '@/theme';

/** Hairstyle photo tile (`.ph`): 4:5 by default, a placeholder until photos exist. */
export function StylePhoto({ style, shape = 'portrait', size, label }: { style: Pick<Hairstyle, 'name' | 'thumb'> & { images?: Hairstyle['images'] } | StyleRef | null | undefined; shape?: 'portrait' | 'square'; size?: number; label?: boolean }) {
  const [failed, setFailed] = useState(false);
  const box: StyleProp<ViewStyle> = [s.ph, size ? { width: size, height: size } : { width: '100%', aspectRatio: shape === 'square' ? 1 : 4 / 5 }, size && size <= 30 ? { borderRadius: 8 } : null];
  if (!style) return <View style={box}><View style={s.phMiss}><Icon name="scissors" size="lg" color={palette.steel}/><Text style={s.phMissB}>No style selected</Text></View></View>;
  const uri = mediaUrl('hairstyles', style.thumb ?? ('images' in style ? style.images?.[0]?.path : null));
  return <View style={box}>
    {(!uri || failed) && (size ?? 99) > 30 && <View style={s.phMiss}><Icon name="image" size="lg" color={palette.steel}/><Text style={s.phMissB}>Photos coming soon</Text>{label !== false && <Text style={s.phMissS} numberOfLines={2}>{style.name}</Text>}</View>}
    {uri && !failed && <Image source={{ uri }} onError={() => setFailed(true)} accessibilityLabel={`${style.name}, front view`} resizeMode="cover" style={StyleSheet.absoluteFill}/>}
  </View>;
}

/** Swipeable angle gallery with labelled thumbnails (`.gal`). */
export function Gallery({ style }: { style: Hairstyle }) {
  const { width } = useWindowDimensions();
  // Slides are as wide as the space the gallery is given (a screen, a card or a sheet).
  const [measured, setMeasured] = useState(0);
  const slide = measured || Math.min(width, 480) - 32;
  const [index, setIndex] = useState(0);
  const ref = useRef<ScrollView>(null);
  if (!style.images.length) return <StylePhoto style={style}/>;
  const go = (i: number) => { setIndex(i); ref.current?.scrollTo({ x: i * slide, animated: true }); };
  return <View style={{ gap: 8 }} onLayout={e => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== measured) setMeasured(w); }}>
    <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} accessibilityLabel={`${style.name} photographs. Swipe to change angle.`}
      onMomentumScrollEnd={e => setIndex(Math.round(e.nativeEvent.contentOffset.x / slide))} onScroll={e => setIndex(Math.round(e.nativeEvent.contentOffset.x / slide))} scrollEventThrottle={64}
      style={{ borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, width: slide }}>
      {style.images.map(im => <View key={im.label} style={{ width: slide - 2, aspectRatio: 4 / 5, maxHeight: 520, backgroundColor: palette.white }}>
        <Image source={{ uri: mediaUrl('hairstyles', im.path) ?? undefined }} accessibilityLabel={`${style.name}, ${im.label} view`} resizeMode="cover" style={{ width: '100%', height: '100%' }}/>
      </View>)}
    </ScrollView>
    <Text style={{ textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, color: palette.steel }}>{style.images[index]?.label} view · {index + 1} of {style.images.length}</Text>
    {style.images.length > 1 && <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      {style.images.map((im, i) => <Pressable key={im.label} accessibilityRole="button" accessibilityLabel={`Show ${im.label} view`} accessibilityState={{ selected: i === index }} onPress={() => go(i)}
        style={[s.galth, i === index && { borderColor: palette.teal, backgroundColor: palette.tealLight }]}>
        <Image source={{ uri: mediaUrl('hairstyles', im.path) ?? undefined }} resizeMode="cover" style={{ width: '100%', height: 64, borderRadius: 8, backgroundColor: palette.white }}/>
        <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 10.5, color: i === index ? palette.tealDark : palette.steel }}>{im.label}</Text>
      </Pressable>)}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  ph: { position: 'relative', borderRadius: 14, overflow: 'hidden', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line },
  phMiss: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 3, padding: 8 },
  phMissB: { fontFamily: fonts.bold, fontSize: 11, color: palette.tealDark, textAlign: 'center' },
  phMissS: { fontFamily: fonts.semibold, fontSize: 10.5, color: palette.steel, opacity: 0.85, textAlign: 'center' },
  galth: { width: 72, borderWidth: 2, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 12, padding: 3, alignItems: 'center', gap: 2 },
});
