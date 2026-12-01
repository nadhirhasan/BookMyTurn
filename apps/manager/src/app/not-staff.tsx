// Signed in, but the account is not linked to a salon (or the salon could not be loaded).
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
      <Text accessibilityRole="header" style={[type.section, { textAlign: 'center' }]}>{failed ? 'Could not load your salon' : 'Not linked to a salon yet'}</Text>
      <Text style={[type.small, { textAlign: 'center' }]}>{failed ? loadError
        : `${email ?? 'This account'} is not on any salon's staff list. Ask the salon owner to add this email address in ${brand.business} → Staff, then try again.`}</Text>
      <Btn label="Try again" onPress={retry}/>
      <Btn variant="soft" glyph="logout" label="Sign out" onPress={() => void signOut()}/>
    </Card>
  </ScrollView></KeyboardAvoidingView>;
}
