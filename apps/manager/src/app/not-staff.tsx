// Signed in, but the account is not linked to a salon (or the salon could not be loaded).
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Card } from '@customer/components/kit';
import { IconTile } from '@/components/biz';
import { useBusiness } from '@/providers/BusinessProvider';
import { brand, type } from '@/theme';

export default function NotStaff() {
  const insets = useSafeAreaInsets();
  const { mode, email, loadError, retry, signOut } = useBusiness();
  const failed = mode === 'error';
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}><ScrollView keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} contentContainerStyle={{ paddingTop: insets.top + 40, paddingHorizontal: 16, width: '100%', maxWidth: 440, alignSelf: 'center' }}>
    <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
      <IconTile name={failed ? 'alert' : 'building'}/>
      <Text accessibilityRole="header" style={[type.section, { textAlign: 'center' }]}>{failed ? 'Could not load your salon' : 'No business on this account yet'}</Text>
      <Text style={[type.small, { textAlign: 'center' }]}>{failed ? loadError
        : `You are signed in as ${email ?? 'this account'}. If you own a salon, set up your business now: it takes one step.`}</Text>
      {failed ? <Btn label="Try again" onPress={retry}/> : <Btn glyph="building" label="Set up my business" onPress={() => router.push('/register')}/>}
      {!failed && <Text style={[type.caption, { textAlign: 'center' }]}>Work at a salon? Ask the owner to add this email in {brand.business} → Staff, then tap Try again.</Text>}
      {!failed && <Btn variant="ghost" label="Try again" onPress={retry}/>}
      <Btn variant="soft" glyph="logout" label="Sign out" onPress={() => void signOut()}/>
    </Card>
  </ScrollView></KeyboardAvoidingView>;
}
