import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { Btn, Field } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { BackBtn, Screen } from '@/components/groomio/ui';
import { scannedSalon } from '@/lib/scan-salon';
import { palette, type } from '@/theme';

// A salon QR only opens that salon's page. It never counts as arriving at the salon.
export default function ScanSalon() {
  const [permission, requestPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const navigating = useRef(false);
  const open = (value: string) => {
    if (navigating.current) return;
    const slug = scannedSalon(value);
    if (!slug) { setError('This is not a salon QR. Scan the Groomio code displayed at the salon.'); return; }
    navigating.current = true;
    router.replace({ pathname: '/salon/[slug]', params: { slug } });
  };
  return <Screen testID="scan">
    <BackBtn/>
    <Text accessibilityRole="header" style={type.title}>Scan a salon QR code</Text>
    <Text style={type.body}>Point your camera at the Groomio code at the salon door or desk to open its page.</Text>
    {permission?.granted && focused ? <View style={{ height: 340, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: palette.line }}>
      <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => open(data)} onMountError={() => setError('The camera could not open. Paste the salon QR link below instead.')}/>
      <View pointerEvents="none" style={{ position: 'absolute', top: 60, left: 40, right: 40, bottom: 60, borderRadius: 18, borderWidth: 2, borderColor: palette.teal }}/>
    </View> : <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
      <View style={{ width: 80, height: 80, borderRadius: 24, backgroundColor: palette.tealLight, alignItems: 'center', justifyContent: 'center' }}><Icon name="qr" size={34} color={palette.teal}/></View>
      <Text style={[type.caption, { textAlign: 'center' }]}>Camera access is used only to read the salon QR.</Text>
      <Btn label={permission?.canAskAgain === false ? 'Open camera settings' : 'Allow camera'} onPress={() => { if (permission?.canAskAgain === false && Platform.OS !== 'web') void Linking.openSettings(); else void requestPermission(); }}/>
    </View>}
    <Field label="Salon QR link" value={link} onChangeText={v => { setLink(v); setError(null); }} autoCapitalize="none" autoCorrect={false}/>
    <Btn label="Open salon link" variant="ghost" onPress={() => open(link)}/>
    {error && <Text accessibilityRole="alert" style={[type.body, { color: palette.badInk }]}>{error}</Text>}
  </Screen>;
}
