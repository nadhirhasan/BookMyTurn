import { useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Chip, Eyebrow, Field, Note, Seg, Sheet, useToast } from '@/components/kit';
import { Hello, Screen } from '@/components/groomio/ui';
import { api } from '@/lib/groomio/api';
import { identifierError, register, requestReset, resetWithCode, signIn } from '@/lib/groomio/auth';
import { useGroomio } from '@/providers/GroomioProvider';
import { brand, fonts, palette, type } from '@/theme';

export default function Welcome() {
  const { authMode, setAuthMode, continueAsGuest, adoptTicket } = useGroomio();
  const toast = useToast();
  const reg = authMode === 'register';
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [key, setKey] = useState('');
  const [reopening, setReopening] = useState(false);
  const [forgot, setForgot] = useState<'closed' | 'request' | 'code'>('closed');

  const submit = async () => {
    setBusy(true);
    const result = reg ? await register(name, id, pw, pw2) : await signIn(id, pw);
    setBusy(false);
    if (!result.ok) { toast(result.error); return; }
    setPw(''); setPw2('');
    toast(reg ? `Account created. Welcome, ${name.trim().split(' ')[0]}!` : 'Welcome back!', 'good');
  };
  const reopen = async () => {
    if (!token.trim() || !key.trim()) { toast('That code and key do not match an active queue.'); return; }
    setReopening(true);
    try {
      const r = await api.reopen(token.trim(), key.trim());
      if (r.ok) { adoptTicket(r.ticket, key.trim().toUpperCase()); continueAsGuest(); toast('Queue reopened.', 'good'); }
      else toast(r.reason === 'locked' ? `Too many attempts. Try again in ${r.minutes ?? 5} min.` : 'That code and key do not match an active queue.');
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not reopen your queue.'); }
    setReopening(false);
  };

  return <Screen testID="welcome">
    <View style={{ maxWidth: 440, width: '100%', alignSelf: 'center', gap: 14, paddingTop: 8 }}>
      <Hello>
        <Eyebrow color="#fff" style={{ opacity: 0.8 }}><Text style={{ textTransform: 'none', letterSpacing: 0 }}>{brand.name}</Text> · Customer app</Eyebrow>
        <Text accessibilityRole="header" style={[type.hero, { marginTop: 6 }]}>Join the queue from anywhere</Text>
        <Text style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: '#fff', opacity: 0.85 }}>{brand.tagline}</Text>
      </Hello>
      <Btn label="Continue as Guest" size="lg" block onPress={continueAsGuest}/>
      <Text style={[type.caption, { textAlign: 'center', marginTop: -6 }]}>No account or password needed. Browse, pick a style and join a queue.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, borderTopWidth: 1, borderColor: palette.line }}/><Text style={[type.caption, { fontFamily: fonts.bold }]}>OR</Text><View style={{ flex: 1, borderTopWidth: 1, borderColor: palette.line }}/>
      </View>
      <Seg value={authMode} onChange={setAuthMode} options={[{ value: 'login', label: 'Log in' }, { value: 'register', label: 'Create account' }]}/>
      <Card style={{ gap: 14 }}>
        {reg && <Field label="Name" value={name} onChangeText={setName} maxLength={40} autoComplete="name" textContentType="name"/>}
        <Field label="Email address" value={id} onChangeText={setId} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username"/>
        <Field label={reg ? 'Create password' : 'Password'} value={pw} onChangeText={setPw} secureTextEntry autoComplete={reg ? 'new-password' : 'current-password'} textContentType={reg ? 'newPassword' : 'password'}
          hint={reg ? 'Choose a new password just for Groomio. At least 8 characters.' : undefined} onSubmitEditing={reg ? undefined : () => void submit()}/>
        {reg && <Field label="Confirm password" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void submit()}/>}
        <Btn label={reg ? 'Create account' : 'Log in'} block loading={busy} onPress={() => void submit()} style={{ paddingVertical: 13 }}/>
        {!reg && <View style={{ alignSelf: 'flex-start' }}><Chip label="Forgot password?" onPress={() => setForgot('request')}/></View>}
      </Card>
      <Card style={{ gap: 14 }}>
        <Eyebrow>Already in a queue?</Eyebrow>
        <Text style={type.caption}>Enter your queue token and private queue key to reopen your queue on this device.</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field style={{ flex: 1 }} label="Queue token" placeholder="UN024" value={token} onChangeText={setToken} maxLength={8} autoCapitalize="characters" autoCorrect={false}/>
          <Field style={{ flex: 1 }} label="Queue key" placeholder="K7P2X9" value={key} onChangeText={setKey} maxLength={8} autoCapitalize="characters" autoCorrect={false}/>
        </View>
        <Btn label="Reopen my queue" variant="soft" loading={reopening} onPress={() => void reopen()}/>
      </Card>
      <Note glyph="shield"><Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>Secure sign-in.</Text> Passwords are handled by the Groomio account service and never stored on this device. Repeated failed attempts pause sign-in for 5 minutes.</Note>
    </View>
    <ForgotPassword step={forgot} setStep={setForgot} initial={id}/>
  </Screen>;
}

function ForgotPassword({ step, setStep, initial }: { step: 'closed' | 'request' | 'code'; setStep: (s: 'closed' | 'request' | 'code') => void; initial: string }) {
  const toast = useToast();
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setStep('closed'); setCode(''); setPw(''); setPw2(''); };
  const send = async () => {
    const who = id || initial;
    const bad = identifierError(who);
    if (bad) { toast(bad); return; }
    setBusy(true); const r = await requestReset(who); setBusy(false);
    if (!r.ok) { toast(r.error); return; }
    setId(who); setStep('code');
  };
  const apply = async () => {
    setBusy(true); const r = await resetWithCode(id, code, pw, pw2); setBusy(false);
    if (!r.ok) { toast(r.error); return; }
    close(); toast('Password updated. You are signed in.', 'good');
  };
  return <>
    <Sheet visible={step === 'request'} title="Forgot password?" onClose={close}>
      <Text style={type.small}>Enter the email address of your Groomio account. We will send a 6-digit reset code that expires in 10 minutes.</Text>
      <Field label="Email address" value={id || initial} onChangeText={setId} autoCapitalize="none" keyboardType="email-address" autoComplete="email" autoFocus/>
      <Btn label="Send reset code" block loading={busy} onPress={() => void send()}/>
    </Sheet>
    <Sheet visible={step === 'code'} title="Enter reset code" onClose={close}>
      <Note glyph="shield">If an account exists for {id}, a 6-digit code is on its way. Check your inbox and spam folder.</Note>
      <Field label="6-digit code" value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode"/>
      <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password"/>
      <Field label="Confirm new password" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password"/>
      <Btn label="Reset password" block loading={busy} onPress={() => void apply()}/>
    </Sheet>
  </>;
}
