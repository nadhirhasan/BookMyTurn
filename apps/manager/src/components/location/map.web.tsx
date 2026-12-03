// Web map (OpenStreetMap through Leaflet). The pin stays in the middle; the owner moves the map.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type * as Leaflet from 'leaflet';
import './leaflet.css';
import { palette, type } from '@/theme';
import type { PinMapProps } from './map.types';

export function PinMap({ start, focus, onCenter }: PinMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const report = useRef(onCenter);
  const first = useRef(start);
  const [failed, setFailed] = useState(false);
  useEffect(() => { report.current = onCenter; }, [onCenter]);
  useEffect(() => {
    let live = true;
    let watch: ResizeObserver | null = null;
    void import('leaflet').then(L => {
      if (!live || !box.current) return;
      const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([first.current.latitude, first.current.longitude], 17);
      map.current = m;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' })
        .on('tileerror', () => { if (live) setFailed(true); }).addTo(m);
      m.on('moveend', () => { const c = m.getCenter(); report.current({ latitude: c.lat, longitude: c.lng }); });
      if (typeof ResizeObserver !== 'undefined') { watch = new ResizeObserver(() => m.invalidateSize()); watch.observe(box.current); }
      m.invalidateSize();
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; watch?.disconnect(); map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => { if (focus) map.current?.setView([focus.latitude, focus.longitude], 17); }, [focus]);
  return <View style={{ flex: 1 }}>
    <div ref={box} role="region" aria-label="Map. Move it to put the pin on your salon." style={{ position: 'absolute', inset: 0, zIndex: 0, background: palette.bg }}/>
    {failed && <View style={{ position: 'absolute', top: 12, left: 54, right: 12, padding: 10, borderRadius: 12, backgroundColor: palette.white, zIndex: 2 }}>
      <Text accessibilityRole="alert" style={type.caption}>The map could not load. Check your connection, or use your current location.</Text>
    </View>}
  </View>;
}
