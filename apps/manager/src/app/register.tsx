// Register Your Salon (prototype bizReg): six guided steps for a new owner. The owner creates their
// own account, then their business, salons, services, staff and branches go live at once.
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@customer/components/Icon';
import { Btn, Card, Field, Note, Pill, Toggle, useToast } from '@customer/components/kit';
import { identifierError } from '@customer/lib/groomio/auth';
import { Picker } from '@/components/biz';
import { ApiError, registerSalon, staffAuth, type Registration } from '@/lib/staff/api';
import { ROLE_LABEL } from '@/lib/staff/types';
import { useBusiness } from '@/providers/BusinessProvider';
import { brand, fonts, palette, type } from '@/theme';

const STEPS = ['Owner account', 'Salon details', 'Services', 'Staff', 'Branches', 'Launch'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+?[0-9 ]{7,20}$/;
// The prototype's service menu; the first four start switched on.
const CATALOG: Registration['services'] = [
  { code: 'haircut', name: 'Haircut', price: 800, minutes: 25, icon: 'scissors', hair: true, enabled: true },
  { code: 'beard', name: 'Beard trimming', price: 500, minutes: 15, icon: 'scissors', enabled: true },
  { code: 'hairbeard', name: 'Haircut and beard', price: 1200, minutes: 35, icon: 'scissors', hair: true, enabled: true },
  { code: 'facial', name: 'Facial', price: 2000, minutes: 45, icon: 'spark', enabled: true },
  { code: 'cleanup', name: 'Cleanup', price: 1000, minutes: 30, icon: 'spark', enabled: false },
  { code: 'treatment', name: 'Hair treatment', price: 2500, minutes: 50, icon: 'spark', enabled: false },
  { code: 'massage', name: 'Head massage', price: 700, minutes: 15, icon: 'user', enabled: false },
  { code: 'kids', name: "Children's haircut", price: 600, minutes: 20, icon: 'users', hair: true, enabled: false },
  { code: 'baby', name: 'Baby haircut', price: 500, minutes: 20, icon: 'users', hair: true, enabled: false },
  { code: 'other', name: 'Other services', price: 800, minutes: 20, icon: 'plus', enabled: false },
];

export default function Register() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { mode, email: signedInEmail, setRegistering, finishRegistration, retry } = useBusiness();
  const signedIn = mode === 'notstaff' || (mode === 'register' && !!signedInEmail);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [owner, setOwner] = useState({ name: '', phone: '', email: '', pw: '', pw2: '' });
  const [salon, setSalon] = useState({ name: '', branch: 'Main', phone: '', address: '', mapUrl: '', opensAt: '09:00', closesAt: '20:00', description: '' });
  const [services, setServices] = useState(CATALOG);
  const [custom, setCustom] = useState({ name: '', price: '' });
  const [staff, setStaff] = useState<Registration['staff']>([]);
  const [person, setPerson] = useState<Registration['staff'][number]>({ name: '', role: 'barber', email: '' });
  const [branches, setBranches] = useState<Registration['branches']>([]);
  const [extra, setExtra] = useState({ name: '', phone: '', address: '', opensAt: '09:00', closesAt: '20:00' });

  const validate = (): string | null => {
    if (step === 0) {
      if (owner.name.trim().length < 2) return 'Enter your name.';
      if (owner.phone.replace(/\D/g, '').length < 9 || !PHONE.test(owner.phone.trim())) return 'Enter a valid contact number.';
      if (!signedIn) {
        const bad = identifierError(owner.email);
        if (bad) return bad;
        if ([...owner.pw].length < 8) return 'Use a password of at least 8 characters.';
        if (owner.pw !== owner.pw2) return 'The two passwords do not match.';
      }
    }
    if (step === 1) {
      if (salon.name.trim().length < 2) return 'Enter the salon name.';
      if (!PHONE.test(salon.phone.trim())) return 'Enter the salon contact number.';
      if (salon.address.trim().length < 4) return 'Enter the salon address.';
      if (salon.mapUrl.trim() && !/^https:\/\//.test(salon.mapUrl.trim())) return 'Enter a Google Maps link starting with https://, or leave it empty.';
      if (!TIME.test(salon.opensAt) || !TIME.test(salon.closesAt) || salon.closesAt <= salon.opensAt) return 'Enter the hours as HH:MM, with closing after opening.';
    }
    if (step === 2 && !services.some(s => s.enabled && s.price > 0)) return 'Turn on at least one service and set its starting price.';
    if (step === 3 && !staff.some(s => s.role === 'barber')) return 'Add at least one barber so customers can join your queue.';
    return null;
  };

  const next = async () => {
    const bad = validate();
    if (bad) { setError(bad); toast(bad); return; }
    setError(null);
    if (step < STEPS.length - 1) { setStep(step + 1); return; }
    // Launch: create the owner's own account (unless already signed in), then the salon.
    setBusy(true);
    setRegistering(true);
    if (!signedIn && !signedInEmail) {
      const r = await staffAuth.register(owner.name, owner.email, owner.pw, owner.pw2);
      if (!r.ok) { setBusy(false); setRegistering(false); toast(r.error); setStep(0); return; }
    }
    try {
      const me = await registerSalon({
        owner: { name: owner.name.trim(), phone: owner.phone.trim() },
        salon: { ...salon, name: salon.name.trim(), branch: salon.branch.trim(), phone: salon.phone.trim(), address: salon.address.trim(), mapUrl: salon.mapUrl.trim(), description: salon.description.trim() },
        services, staff, branches,
      });
      finishRegistration(me);
      toast(`${salon.name.trim()} is live. Customers can find it and join your queue now.`, 'good');
    } catch (e) {
      setBusy(false);
      toast(e instanceof ApiError ? e.message : 'Could not register your salon. Please try again.');
    }
  };
  const back = () => {
    if (step > 0) { setStep(step - 1); setError(null); return; }
    setRegistering(false);
    if (signedInEmail) retry();
    router.replace(signedInEmail ? '/not-staff' : '/sign-in');
  };

  const addCustom = () => {
    const n = custom.name.trim();
    if (n.length < 2) { toast('Enter a service name.'); return; }
    if (services.some(s => s.name.toLowerCase() === n.toLowerCase())) { toast('A service with that name already exists.'); return; }
    setServices([...services, { name: n, price: Math.max(0, Number(custom.price) || 0), minutes: 20, icon: 'scissors', enabled: true }]);
    setCustom({ name: '', price: '' });
  };
  const addPerson = () => {
    if (person.name.trim().length < 2) { toast('Enter a name.'); return; }
    if (person.email.trim() && identifierError(person.email)) { toast('Enter a valid email address, or leave it empty.'); return; }
    if (person.email.trim() && staff.some(s => s.email.toLowerCase() === person.email.trim().toLowerCase())) { toast('Each staff member needs a different email address.'); return; }
    setStaff([...staff, { ...person, name: person.name.trim(), email: person.email.trim().toLowerCase() }]);
    setPerson({ name: '', role: 'barber', email: '' });
  };
  const addBranch = () => {
    if (extra.name.trim().length < 2 || extra.address.trim().length < 4 || !PHONE.test(extra.phone.trim())) { toast('Enter the branch name, contact number and address.'); return; }
    if (!TIME.test(extra.opensAt) || !TIME.test(extra.closesAt) || extra.closesAt <= extra.opensAt) { toast('Enter the hours as HH:MM, with closing after opening.'); return; }
    setBranches([...branches, { ...extra, name: extra.name.trim(), address: extra.address.trim(), phone: extra.phone.trim() }]);
    setExtra({ name: '', phone: '', address: '', opensAt: '09:00', closesAt: '20:00' });
  };

  const hours = (v: { opensAt: string; closesAt: string }, set: (p: { opensAt?: string; closesAt?: string }) => void) => <View style={{ flexDirection: 'row', gap: 10 }}>
    <Field style={{ flex: 1 }} label="Opens" value={v.opensAt} onChangeText={t => set({ opensAt: t })} placeholder="09:00" maxLength={5}/>
    <Field style={{ flex: 1 }} label="Closes" value={v.closesAt} onChangeText={t => set({ closesAt: t })} placeholder="20:00" maxLength={5}/>
  </View>;
  const row = (l: string, v: string | number) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><Text style={type.small}>{l}</Text><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 13, color: palette.text, textAlign: 'right' }}>{v}</Text></View>;

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      {step === 0 && <Btn variant="soft" size="sm" glyph="back" label={signedIn ? 'Back' : 'Back to sign in'} onPress={back} style={{ alignSelf: 'flex-start' }}/>}
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={type.eyebrow}><Text style={{ textTransform: 'none', letterSpacing: 0 }}>{brand.name}</Text> · Register Your Salon</Text>
            <Text accessibilityRole="header" style={type.section}>{STEPS[step]}</Text>
          </View>
          <Pill label={`Step ${step + 1} of ${STEPS.length}`}/>
        </View>
        <View accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {STEPS.map((l, i) => <View key={l} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: i <= step ? palette.teal : palette.steelLight, alignItems: 'center', justifyContent: 'center' }}>
              {i < step ? <Icon name="check" size="sm" color="#fff"/> : <Text style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 11, color: '#fff' }}>{i + 1}</Text>}
            </View>
          </View>)}
        </View>

        {step === 0 && <>
          <Text style={type.small}>Create the owner account. You choose your own {brand.name} password.</Text>
          <Field label="Owner name" value={owner.name} onChangeText={v => setOwner({ ...owner, name: v })} autoComplete="name" maxLength={40}/>
          <Field label="Contact number" value={owner.phone} onChangeText={v => setOwner({ ...owner, phone: v })} keyboardType="phone-pad" autoComplete="tel"/>
          {signedIn ? <Note glyph="shield">You are signed in as {signedInEmail}. Your salon will be linked to this account.</Note> : <>
            <Field label="Email address" value={owner.email} onChangeText={v => setOwner({ ...owner, email: v })} autoCapitalize="none" keyboardType="email-address" autoComplete="email" hint="You sign in to the Business app with this email."/>
            <Field label="Create password" value={owner.pw} onChangeText={v => setOwner({ ...owner, pw: v })} secureTextEntry autoComplete="new-password" hint="At least 8 characters."/>
            <Field label="Confirm password" value={owner.pw2} onChangeText={v => setOwner({ ...owner, pw2: v })} secureTextEntry autoComplete="new-password"/>
          </>}
        </>}

        {step === 1 && <>
          <Field label="Salon name" value={salon.name} onChangeText={v => setSalon({ ...salon, name: v })} maxLength={60}/>
          <Field label="Branch name (shown after the salon name)" value={salon.branch} onChangeText={v => setSalon({ ...salon, branch: v })} placeholder="e.g. Akurana" maxLength={40}
            hint={salon.name.trim() ? `Customers see "${salon.name.trim()} — ${salon.branch.trim() || 'Main'}".` : undefined}/>
          <Field label="Salon contact number" value={salon.phone} onChangeText={v => setSalon({ ...salon, phone: v })} keyboardType="phone-pad"/>
          <Field label="Map location (Google Maps link)" optional value={salon.mapUrl} onChangeText={v => setSalon({ ...salon, mapUrl: v })} autoCapitalize="none" keyboardType="url" placeholder="https://maps.google.com/..."/>
          <Field label="Address" value={salon.address} onChangeText={v => setSalon({ ...salon, address: v })} maxLength={160}/>
          {hours(salon, p => setSalon({ ...salon, ...p }))}
          <Field label="Description" optional value={salon.description} onChangeText={v => setSalon({ ...salon, description: v })} multiline maxLength={500} placeholder="What makes your salon special"/>
        </>}

        {step === 2 && <>
          <Text style={type.small}>Set a <Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>starting price</Text> for each service. Customers see it as &quot;From LKR x&quot; in your service menu only.</Text>
          {services.map((v, i) => <View key={v.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.line }}>
            <Toggle on={v.enabled} accessibilityLabel={`Offer ${v.name}`} onChange={on => setServices(services.map((x, j) => j === i ? { ...x, enabled: on } : x))}/>
            <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 13, color: palette.text }}>{v.name}</Text>
            <TextInput accessibilityLabel={`Starting price for ${v.name}`} value={String(v.price)} onChangeText={t => setServices(services.map((x, j) => j === i ? { ...x, price: Number(t.replace(/\D/g, '')) || 0 } : x))}
              keyboardType="number-pad" inputMode="numeric" style={{ width: 96, borderWidth: 1.5, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, fontFamily: fonts.medium, fontSize: 14, color: palette.text, backgroundColor: palette.white, outlineStyle: 'none' } as object}/>
          </View>)}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end', borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 10 }}>
            <Field style={{ flexGrow: 1, flexBasis: 160 }} label="Custom service name" value={custom.name} onChangeText={v => setCustom({ ...custom, name: v })} maxLength={40}/>
            <Field style={{ width: 110 }} label="From LKR" value={custom.price} onChangeText={v => setCustom({ ...custom, price: v.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric"/>
            <Btn variant="soft" glyph="plus" label="Add" onPress={addCustom}/>
          </View>
        </>}

        {step === 3 && <>
          <Text style={type.small}>Add the people who will use {brand.name}. Each one creates their own password with the email you enter here, then opens your salon in the Business app.</Text>
          {staff.map((p, i) => <View key={`${p.name}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.line }}>
            <View style={{ flex: 1 }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 13, color: palette.text }}>{p.name} · {ROLE_LABEL[p.role]}</Text>
              <Text style={type.caption}>{p.email || 'No sign-in email yet'}</Text></View>
            <Btn size="sm" variant="danger" glyph="x" label="Remove" accessibilityLabel={`Remove ${p.name}`} onPress={() => setStaff(staff.filter((_, j) => j !== i))}/>
          </View>)}
          {!staff.length && <Text style={type.small}>No staff added yet.</Text>}
          <Card flat style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field style={{ flex: 1 }} label="Name" value={person.name} onChangeText={v => setPerson({ ...person, name: v })} maxLength={40}/>
              <Picker style={{ flex: 1 }} label="Role" value={person.role} options={(['barber', 'manager', 'receptionist'] as const).map(r => ({ value: r, label: ROLE_LABEL[r] }))} onChange={v => setPerson({ ...person, role: v })}/>
            </View>
            <Field label="Sign-in email" optional value={person.email} onChangeText={v => setPerson({ ...person, email: v })} autoCapitalize="none" keyboardType="email-address"/>
            <Btn variant="soft" glyph="plus" label="Add staff member" onPress={addPerson}/>
          </Card>
        </>}

        {step === 4 && <>
          <Text style={type.small}>Each branch appears as its own salon in the customer app, with its own queue, staff, services and records. Skip this if you have one branch. You can add more later.</Text>
          {branches.map((b, i) => <View key={`${b.name}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.line }}>
            <View style={{ flex: 1 }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 13, color: palette.text }}>{b.name}</Text><Text style={type.caption}>{b.address}</Text></View>
            <Btn size="sm" variant="danger" glyph="x" label="Remove" accessibilityLabel={`Remove ${b.name}`} onPress={() => setBranches(branches.filter((_, j) => j !== i))}/>
          </View>)}
          {!branches.length && <Text style={type.small}>No additional branches.</Text>}
          <Card flat style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field style={{ flex: 1 }} label="Branch name" value={extra.name} onChangeText={v => setExtra({ ...extra, name: v })} placeholder="e.g. Kandy" maxLength={40}/>
              <Field style={{ flex: 1 }} label="Contact number" value={extra.phone} onChangeText={v => setExtra({ ...extra, phone: v })} keyboardType="phone-pad"/>
            </View>
            <Field label="Address" value={extra.address} onChangeText={v => setExtra({ ...extra, address: v })} maxLength={160}/>
            {hours(extra, p => setExtra({ ...extra, ...p }))}
            <Btn variant="soft" glyph="plus" label="Add branch" onPress={addBranch}/>
          </Card>
        </>}

        {step === 5 && <>
          <Card flat style={{ gap: 6, backgroundColor: palette.tealLight, borderColor: palette.tealBorder }}>
            <Text style={type.eyebrow}>Review</Text>
            {row('Owner', owner.name.trim())}
            {row('Salon', `${salon.name.trim()} — ${salon.branch.trim() || 'Main'}`)}
            {row('Extra branches', branches.length)}
            {row('Services', services.filter(s => s.enabled).length)}
            {row('Staff', staff.length)}
          </Card>
          <Note glyph="shield">Your salon goes live in the {brand.name} customer app as soon as you launch. Customers can find it and join your queue straight away.</Note>
        </>}

        {error && <Text accessibilityRole="alert" style={[type.caption, { color: palette.badInk }]}>{error}</Text>}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
          <Btn variant="soft" glyph="back" label="Back" disabled={busy} onPress={back}/>
          <Btn label={step === STEPS.length - 1 ? 'Create account and launch' : 'Continue'} loading={busy} onPress={() => void next()} style={{ minWidth: 160, flexShrink: 1 }}/>
        </View>
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}
