// Register Your Salon: the owner creates their account and business in one short form, then lands
// on their dashboard. Salons, services and staff are optional and added from inside the app.
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Card, Chip, Field, Note, useToast } from '@customer/components/kit';
import { identifierError } from '@customer/lib/groomio/auth';
import { ApiError, registerSalon, staffAuth } from '@/lib/staff/api';
import { useBusiness } from '@/providers/BusinessProvider';
import { brand, fonts, palette, type } from '@/theme';

const PHONE = /^\+?[0-9 ]{7,20}$/;
type Form = { name: string; phone: string; business: string; email: string; pw: string; pw2: string };
type Errors = Partial<Record<keyof Form, string>>;

export default function Register() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { mode, email: signedInEmail, setRegistering, finishRegistration, retry } = useBusiness();
  // Already signed in (an account that is not on any staff list): only the business details are needed.
  const [signedIn] = useState(() => !!signedInEmail && mode === 'notstaff');
  const [f, setF] = useState<Form>({ name: '', phone: '', business: '', email: '', pw: '', pw2: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  // After the account is created, a retry only needs the business step.
  const [accountReady, setAccountReady] = useState(false);
  const set = (k: keyof Form) => (v: string) => { setF(x => ({ ...x, [k]: v })); if (errors[k]) setErrors(e => ({ ...e, [k]: undefined })); };

  const check = (): Errors => {
    const e: Errors = {};
    if (f.name.trim().length < 2) e.name = 'Enter your name.';
    if (f.phone.replace(/\D/g, '').length < 9 || !PHONE.test(f.phone.trim())) e.phone = 'Enter a valid mobile number, for example 077 123 4567.';
    if (f.business.trim().length < 2) e.business = 'Enter your business name.';
    if (!signedIn && !accountReady) {
      const bad = identifierError(f.email);
      if (bad) e.email = bad;
      if ([...f.pw].length < 8) e.pw = 'Use at least 8 characters.';
      else if (f.pw !== f.pw2) e.pw2 = 'The two passwords do not match.';
    }
    return e;
  };

  const submit = async () => {
    const e = check();
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    setRegistering(true);
    // 1. The owner's own account. An email that already has an account signs in with its password.
    if (!signedIn && !accountReady) {
      const r = await staffAuth.register(f.name, f.email, f.pw, f.pw2);
      if (!r.ok && r.code === 'exists') {
        const s = await staffAuth.signIn(f.email, f.pw);
        if (!s.ok) {
          setBusy(false); setRegistering(false);
          setErrors({ pw: `${f.email.trim()} already has a ${brand.name} account, and this is not its password. Enter that account's password, or go back and use Forgot password.` });
          return;
        }
      } else if (!r.ok) {
        setBusy(false); setRegistering(false); setError(r.error); return;
      }
      setAccountReady(true);
    }
    // 2. The business.
    try {
      const me = await registerSalon({ name: f.name.trim(), phone: f.phone.trim(), business: f.business.trim() });
      finishRegistration(me);
      toast(`Welcome to ${brand.business}. Add your salon to start receiving customers.`, 'good');
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === 'already_owner') {
        // This account already runs a business: open it.
        setRegistering(false); retry();
        toast('You already have a business on this account. Opening it.');
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Could not create your business. Check your connection and try again.');
    }
  };

  const back = () => {
    setRegistering(false);
    if (signedInEmail) retry();
    router.replace(signedInEmail ? '/not-staff' : '/sign-in');
  };

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Btn variant="soft" size="sm" glyph="back" label={signedIn ? 'Back' : 'Back to sign in'} disabled={busy} onPress={back} style={{ alignSelf: 'flex-start' }}/>
      <Card style={{ gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Text style={type.eyebrow}><Text style={{ textTransform: 'none', letterSpacing: 0 }}>{brand.name}</Text> · Register Your Salon</Text>
          <Text accessibilityRole="header" style={type.section}>Create your owner account</Text>
          <Text style={type.small}>One step. Add your salons, services and staff from your dashboard whenever you are ready.</Text>
        </View>
        <Field label="Your name" value={f.name} onChangeText={set('name')} error={errors.name} autoComplete="name" textContentType="name" maxLength={40}/>
        <Field label="Mobile number" value={f.phone} onChangeText={set('phone')} error={errors.phone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="077 123 4567"/>
        <Field label="Business name" value={f.business} onChangeText={set('business')} error={errors.business} maxLength={60} autoCapitalize="words" placeholder="e.g. Royal Salon"
          hint={'Customers see it with each salon, for example "Royal Salon — Kandy".'}/>
        {signedIn || accountReady ? <Note glyph="shield">You are signed in as {signedInEmail ?? f.email.trim()}. Your business will be linked to this account.</Note> : <>
          <Field label="Email address" value={f.email} onChangeText={set('email')} error={errors.email} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress"
            hint="You sign in to the Business app with this email."/>
          <Field label="Create password" value={f.pw} onChangeText={set('pw')} error={errors.pw} secureTextEntry={!show} autoComplete="new-password" textContentType="newPassword" hint="At least 8 characters."/>
          <Field label="Confirm password" value={f.pw2} onChangeText={set('pw2')} error={errors.pw2} secureTextEntry={!show} autoComplete="new-password" textContentType="newPassword"
            returnKeyType="go" onSubmitEditing={() => void submit()}/>
          <View style={{ flexDirection: 'row' }}><Chip label={show ? 'Hide passwords' : 'Show passwords'} on={show} onPress={() => setShow(!show)}/></View>
        </>}
        {error && <Text accessibilityRole="alert" style={[type.small, { color: palette.badInk, fontFamily: fonts.bold }]}>{error}</Text>}
        <Btn block label={signedIn || accountReady ? 'Create my business' : 'Create account'} glyph="check" loading={busy} onPress={() => void submit()}/>
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}
