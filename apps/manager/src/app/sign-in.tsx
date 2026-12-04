// Business sign-in (prototype bizAuth, live mode). Staff accounts are added by the salon owner.
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Card, Chip, Field, Gradient, Note, Sheet, useToast } from '@customer/components/kit';
import { identifierError } from '@customer/lib/groomio/auth';
import { staffAuth } from '@/lib/staff/api';
import { brand, colors, palette, type } from '@/theme';

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState<'closed' | 'request' | 'code'>('closed');
  const [joining, setJoining] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await staffAuth.signIn(id, pw);
    setBusy(false);
    if (!r.ok) toast(r.error);
  };
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}><ScrollView keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 440, alignSelf: 'center' }}>
    <Gradient from={palette.tealDark} to={palette.teal} radius={22} style={{ padding: 20, gap: 6 }}>
      <Text style={[type.eyebrow, { color: '#fff', opacity: 0.8 }]}><Text style={{ textTransform: 'none', letterSpacing: 0 }}>{brand.name}</Text> · Business app</Text>
      <Text accessibilityRole="header" style={type.hero}>Run your salon with {brand.name}</Text>
      <Text style={{ color: colors.onBrandMuted, fontSize: 13, lineHeight: 19 }}>Sign in, or register your salon to start receiving customers.</Text>
    </Gradient>
    <Card style={{ gap: 14 }}>
      <Field label="Email address" value={id} onChangeText={setId} autoCapitalize="none" keyboardType="email-address" autoComplete="username" textContentType="username"/>
      <Field label="Password" value={pw} onChangeText={setPw} secureTextEntry={!show} autoComplete="current-password" textContentType="password" onSubmitEditing={() => void submit()}/>
      <Btn block size="lg" glyph="login" label="Sign in" loading={busy} onPress={() => void submit()}/>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Forgot password?" onPress={() => setForgot('request')}/>
        <Chip label={show ? 'Hide password' : 'Show password'} onPress={() => setShow(s => !s)}/>
      </View>
    </Card>
    <Card flat style={{ gap: 8 }}>
      <Text style={type.label}>Joining a salon team?</Text>
      <Text style={type.caption}>If your salon owner added your email address, create your own {brand.name} password here. Your account opens your salon automatically.</Text>
      <Btn variant="ghost" glyph="user" label="Create your staff account" onPress={() => setJoining(true)} style={{ alignSelf: 'flex-start' }}/>
    </Card>
    <Card flat style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
      <View style={{ flexGrow: 1, flexBasis: 180, gap: 2 }}>
        <Text style={type.label}>New to {brand.name}?</Text>
        <Text style={type.caption}>Create your owner account in one step. Add salons, services and staff when you are ready.</Text>
      </View>
      <Btn label="Register Your Salon" onPress={() => router.push('/register')}/>
    </Card>
    <Note glyph="shield">Staff accounts are added by the salon owner. Create your own {brand.name} password with the email your owner added, then sign in here. {brand.name} never asks for your Gmail or other account passwords.</Note>
    <ForgotPassword step={forgot} setStep={setForgot} initial={id}/>
    {joining && <CreateAccount initial={id} onClose={() => setJoining(false)}/>}
  </ScrollView></KeyboardAvoidingView>;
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
    setBusy(true); const r = await staffAuth.requestReset(who); setBusy(false);
    if (!r.ok) { toast(r.error); return; }
    setId(who); setStep('code');
  };
  const apply = async () => {
    setBusy(true); const r = await staffAuth.resetWithCode(id, code, pw, pw2); setBusy(false);
    if (!r.ok) { toast(r.error); return; }
    close(); toast('Password updated. You are signed in.', 'good');
  };
  return <>
    <Sheet visible={step === 'request'} title="Forgot password?" onClose={close}>
      <Text style={type.small}>Enter the email address of your {brand.name} account. We will send a 6-digit reset code that expires in 10 minutes.</Text>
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

function CreateAccount({ initial, onClose }: { initial: string; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initial);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true); const r = await staffAuth.register(name, email, pw, pw2); setBusy(false);
    if (!r.ok) { toast(r.error); return; }
    onClose(); toast(`Welcome to ${brand.name}.`, 'good');
  };
  return <Sheet visible title="Create your staff account" onClose={onClose} footer={<Btn block label="Create account" loading={busy} onPress={() => void create()}/>}>
    <Text style={type.small}>Use the email address your salon owner added for you. You choose your own password; nobody at the salon sees it.</Text>
    <Field label="Your name" value={name} onChangeText={setName} maxLength={40} autoComplete="name"/>
    <Field label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"/>
    <Field label="Create password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" hint="At least 8 characters."/>
    <Field label="Confirm password" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" onSubmitEditing={() => void create()}/>
  </Sheet>;
}
