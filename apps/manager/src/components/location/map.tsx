// Phone map (Apple Maps on iOS, Google Maps on Android). The pin stays in the middle; the owner moves the map.
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import MapView from 'react-native-maps';
import type { PinMapProps } from './map.types';

const ZOOM = { latitudeDelta: 0.004, longitudeDelta: 0.004 };

export function PinMap({ start, focus, onCenter }: PinMapProps) {
  const map = useRef<MapView>(null);
  useEffect(() => { if (focus) map.current?.animateToRegion({ ...focus, ...ZOOM }, 450); }, [focus]);
  return <MapView ref={map} style={StyleSheet.absoluteFill} accessibilityLabel="Map. Move it to put the pin on your salon."
    initialRegion={{ ...start, ...ZOOM }} showsUserLocation showsMyLocationButton={false} toolbarEnabled={false} pitchEnabled={false} rotateEnabled={false}
    onRegionChangeComplete={r => onCenter({ latitude: r.latitude, longitude: r.longitude })}/>;
}
