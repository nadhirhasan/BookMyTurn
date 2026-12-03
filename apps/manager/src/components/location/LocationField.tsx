// "Salon location": the owner pins the salon on a map instead of pasting a link. On a phone the pin also
// fills in the address. Customers get directions and distance from the pin.
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@customer/components/Icon';
import { Btn } from '@customer/components/kit';
import { fonts, palette, shadows, type } from '@/theme';
import { PinMap } from './map';
import { DEFAULT_CENTER, type SalonPoint } from './map.types';

export type { SalonPoint };
export type Place = { address: string; area: string };

const native = Platform.OS !== 'web';
const uniq = (parts: (string | null | undefined)[]) => parts.map(p => p?.trim()).filter((p, i, a): p is string => !!p && a.indexOf(p) === i);

/** The street address and area at a point (phones only; the web has no free geocoder). */
async function placeAt(p: SalonPoint): Promise<Place | null> {
  if (!native) return null;
  try {
    const [g] = await Location.reverseGeocodeAsync(p);
    if (!g) return null;
    const street = g.name && /\d|road|street|mawatha|lane|rd|st\b/i.test(g.name) ? g.name : uniq([g.streetNumber, g.street]).join(' ') || g.name;
    const area = g.district || g.city || g.subregion || '';
    return { address: uniq([street, g.district, g.city]).join(', '), area };
  } catch { return null; }
}

async function deviceLocation(): Promise<SalonPoint | string> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return 'Location is off for this app. Move the map to your salon instead.';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 12000); }),
    ]).finally(() => clearTimeout(timer));
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  } catch {
    return 'Could not find your location. Move the map to your salon instead.';
  }
}

export function LocationField({ label = 'Salon location', value, place, onChange, error }: {
  label?: string; value: SalonPoint | null; place?: string; error?: string | null;
  onChange: (p: SalonPoint, place: Place | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 5 }}>
    <Text style={type.fieldLabel}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}: pinned. Change` : `${label}: pin it on the map`} aria-invalid={!!error} onPress={() => setOpen(true)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 64, borderRadius: 14, borderWidth: 1.5,
        borderColor: error ? palette.bad : value ? palette.tealBorder : palette.line, backgroundColor: value ? palette.tealLight : palette.white }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: value ? palette.white : palette.tealLight }}>
        <Icon name="pin" color={palette.teal}/>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, color: palette.text }}>{value ? place || 'Pinned on the map' : 'Pin your salon on the map'}</Text>
        <Text style={type.caption}>{value ? 'Tap to move the pin.' : 'Customers get directions and distance from this pin.'}</Text>
      </View>
      <Text style={{ flexShrink: 0, fontFamily: fonts.bold, fontSize: 13, color: palette.teal }}>{value ? 'Change' : 'Open map'}</Text>
    </Pressable>
    {!!error && <Text accessibilityRole="alert" style={[type.caption, { color: palette.badInk }]}>{error}</Text>}
    {open && <PinPicker title={label} value={value} onClose={() => setOpen(false)} onDone={(p, pl) => { setOpen(false); onChange(p, pl); }}/>}
  </View>;
}

function PinPicker({ title, value, onClose, onDone }: { title: string; value: SalonPoint | null; onClose: () => void; onDone: (p: SalonPoint, place: Place | null) => void }) {
  const insets = useSafeAreaInsets();
  const [start] = useState(value ?? DEFAULT_CENTER);
  const [center, setCenter] = useState<SalonPoint>(start);
  const [moved, setMoved] = useState(!!value);
  const [focus, setFocus] = useState<SalonPoint | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const gen = useRef(0);

  const locate = async () => {
    setLocating(true); setMessage(null);
    const r = await deviceLocation();
    setLocating(false);
    if (typeof r === 'string') { setMessage(r); return; }
    setFocus(r); setCenter(r); setMoved(true);
  };
  // With no pin yet, start at the owner's current location: most owners register from their salon.
  const auto = useRef(!value);
  useEffect(() => {
    if (!auto.current) return;
    auto.current = false;
    const t = setTimeout(() => { void locate(); }, 0);
    return () => clearTimeout(t);
  }, []);
  // The address under the pin, once the map settles.
  useEffect(() => {
    if (!native) return;
    const g = ++gen.current;
    const t = setTimeout(() => { void placeAt(center).then(p => { if (g === gen.current) setPlace(p); }); }, 500);
    return () => clearTimeout(t);
  }, [center]);
  const search = async () => {
    const q = query.trim();
    if (q.length < 3) return;
    setMessage(null);
    try {
      const [hit] = await Location.geocodeAsync(q);
      if (!hit) { setMessage('No place found. Try a street or town name.'); return; }
      const p = { latitude: hit.latitude, longitude: hit.longitude };
      setFocus(p); setCenter(p); setMoved(true);
    } catch { setMessage('Search is not available right now. Move the map instead.'); }
  };
  const confirm = async () => {
    setSaving(true);
    const pl = place ?? await placeAt(center);
    setSaving(false);
    onDone({ latitude: Math.round(center.latitude * 1e6) / 1e6, longitude: Math.round(center.longitude * 1e6) / 1e6 }, pl);
  };

  return <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" statusBarTranslucent>
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 12, gap: 10, backgroundColor: palette.white, borderBottomWidth: 1, borderBottomColor: palette.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close map" onPress={onClose} hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.tealLight }}>
            <Icon name="x" color={palette.teal}/>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={type.section}>{title}</Text>
            <Text style={type.caption}>Move the map until the pin sits on your salon entrance.</Text>
          </View>
        </View>
        {native && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: palette.line, borderRadius: 14, paddingHorizontal: 12, backgroundColor: palette.white }}>
          <Icon name="search" size="sm" color={palette.steel}/>
          <TextInput accessibilityLabel="Search for a street or area" placeholder="Search for a street or area" placeholderTextColor={palette.text2} value={query}
            onChangeText={setQuery} onSubmitEditing={() => void search()} returnKeyType="search" autoCorrect={false}
            style={{ flex: 1, minHeight: 44, fontFamily: fonts.medium, fontSize: 15, color: palette.text }}/>
        </View>}
      </View>

      <View style={{ flex: 1, minHeight: 200 }}>
        <PinMap start={start} focus={focus} onCenter={p => { setCenter(p); setMoved(true); }}/>
        {/* The pin: its point is the exact centre of the map. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <View style={{ alignItems: 'center', transform: [{ translateY: -22 }] }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: palette.teal, borderWidth: 3, borderColor: palette.white, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.card }}>
              <Icon name="scissors" color={palette.white}/>
            </View>
            <View style={{ width: 3, height: 12, backgroundColor: palette.teal }}/>
            <View style={{ width: 8, height: 4, borderRadius: 4, backgroundColor: '#0003' }}/>
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: insets.bottom + 14, gap: 10, backgroundColor: palette.white, borderTopWidth: 1, borderTopColor: palette.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 }}>
          <Icon name="pin" size="sm" color={palette.teal}/>
          <Text testID="pin-place" numberOfLines={2} style={[type.small, { flex: 1, color: palette.text }]}>
            {place?.address || (moved ? 'Pin placed. Confirm to use this spot.' : 'Move the map to your salon.')}
          </Text>
        </View>
        {!!message && <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.badInk }]}>{message}</Text>}
        <Btn variant="soft" glyph="locate" label={locating ? 'Finding your location…' : 'Use my current location'} disabled={locating} onPress={() => void locate()} block/>
        <Btn label="Confirm location" glyph="check" loading={saving} disabled={locating} onPress={() => void confirm()} block/>
        {locating && <ActivityIndicator color={palette.teal} style={{ position: 'absolute', right: 28, top: 14 }}/>}
      </View>
    </View>
  </Modal>;
}
