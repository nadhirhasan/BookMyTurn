// Queue sheets shared by the Queue, Assist, My queue and Now serving tabs: verify arrival,
// add walk-in, hairstyle reference, complete service and cancel service (the prototype's modals).
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { Btn, Card, Field, Note, Pill, Sheet, useToast } from '@customer/components/kit';
import { Gallery, StylePhoto } from '@customer/components/groomio/media';
import type { Photo } from '@customer/lib/groomio/types';
import { staffApi } from '@/lib/staff/api';
import { can, isWaiting, type Entry } from '@/lib/staff/types';
import { useBusiness } from '@/providers/BusinessProvider';
import { fonts, palette, type } from '@/theme';
import { CodeTag, LKR, Picker, fmtT, shortBranch, type EntryActions } from './biz';

type Open = { kind: 'verify'; entry: Entry | null } | { kind: 'walkin' } | { kind: 'ref'; entry: Entry } | { kind: 'complete'; entry: Entry } | { kind: 'cancel'; entry: Entry } | null;

/** Queue actions for the signed-in role, plus the sheets they open. */
export function useQueueActions() {
  const biz = useBusiness();
  const { me, board, run, setTab, myStatus } = biz;
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const branchName = (id: string) => board?.branches.find(x => x.id === id)?.name ?? '';
  const role = me?.role;
  const mine = role === 'barber';
  const busy = mine ? board?.entries.find(e => e.status === 'in_service' && e.barber?.id === me?.staffId) : undefined;
  const barbersAt = (branch: string) => (board?.barbers ?? []).filter(x => x.branchId === branch && x.status !== 'off');

  const actionsFor = (e: Entry, { assist = false }: { assist?: boolean } = {}): EntryActions => {
    const a: EntryActions = {};
    if (e.hairstyle || e.hasPhoto) a.viewRef = () => { setOpen({ kind: 'ref', entry: e }); if (e.styleAlert) void staffApi.seen(e.id); };
    if (isWaiting(e.status)) {
      if (e.status === 'not_arrived' && can(role, 'arrive')) a.verify = () => setOpen({ kind: 'verify', entry: e });
      if (mine && e.arrived) a.start = {
        disabled: myStatus !== 'available' || !!busy,
        onPress: () => void run(() => staffApi.start(e.id), `Service started for ${e.name}. Confirm the price with the customer.`).then(r => { if (r) setTab('serve'); }),
      };
      if (can(role, 'assign') && !mine) {
        const opts = [{ value: 'any', label: 'Any barber' }, ...barbersAt(e.branchId).map(x => ({ value: x.id, label: x.name, sub: x.status === 'break' ? 'On break' : undefined }))];
        a.assign = <Picker compact label={`Assign barber for ${e.token}`} value={e.barber?.id ?? 'any'} options={opts}
          onChange={v => void run(() => staffApi.assign(e.id, v), r => `${r.token} assigned to ${r.barber?.name ?? 'any barber'}.`)}/>;
      }
      a.absent = () => void run(() => staffApi.absent(e.id), `${e.name} marked absent.`);
      if (can(role, 'cancel') && !mine) a.cancel = () => void run(() => staffApi.cancel(e.id), `${e.token} cancelled.`);
    }
    if (e.status === 'expired' && can(role, 'arrive')) a.reinstate = () => void run(() => staffApi.reinstate(e.id), `${e.name} reinstated with a new arrival code.`);
    if (e.status === 'absent' && can(role, 'arrive') && !mine) a.reinstate = () => void run(() => staffApi.reinstate(e.id), `${e.name} reinstated.`);
    if (e.status === 'in_service' && mine && e.barber?.id === me?.staffId) a.openServe = () => setTab('serve');
    if (assist && e.account && (isWaiting(e.status) || e.status === 'in_service')) a.resend = () => void run(() => staffApi.resend(e.id), 'Queue alert sent.');
    return a;
  };

  const sheets: ReactNode = <>
    {open?.kind === 'verify' && <VerifySheet target={open.entry} onClose={close}/>}
    {open?.kind === 'walkin' && <WalkinSheet onClose={close}/>}
    {open?.kind === 'ref' && <RefSheet entry={open.entry} branch={branchName(open.entry.branchId)} onClose={close}/>}
    {open?.kind === 'complete' && <CompleteSheet entry={open.entry} onClose={close}/>}
    {open?.kind === 'cancel' && <CancelServiceSheet entry={open.entry} onClose={close}/>}
  </>;

  return {
    actionsFor, sheets, branchName,
    verify: () => setOpen({ kind: 'verify', entry: null }),
    walkin: () => setOpen({ kind: 'walkin' }),
    viewRef: (entry: Entry) => setOpen({ kind: 'ref', entry }),
    complete: (entry: Entry) => setOpen({ kind: 'complete', entry }),
    cancelService: (entry: Entry) => setOpen({ kind: 'cancel', entry }),
  };
}

function VerifySheet({ target, onClose }: { target: Entry | null; onClose: () => void }) {
  const { me, board, sel, run, refreshBoard } = useBusiness();
  const toast = useToast();
  const branches = board?.branches ?? [];
  const [branch, setBranch] = useState(target?.branchId ?? (branches.find(x => x.id === sel)?.id ?? branches[0]?.id ?? ''));
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const br = branches.find(x => x.id === branch);
  const submit = async () => {
    if (!/^\d{6}$/.test(code)) { setError('Enter the 6-digit code from the customer.'); return; }
    setBusy(true);
    const r = await run(() => staffApi.verify(branch, code, target?.id));
    setBusy(false);
    if (!r) return;
    if (r.ok) { onClose(); toast(`${r.name} (${r.token}) verified and marked arrived.`, 'good'); void refreshBoard(); return; }
    setCode('');
    setError(r.reason === 'format' ? 'Enter the 6-digit code from the customer.'
      : r.reason === 'locked' ? `Too many wrong codes. Try again in ${r.minutes ?? 5} min.`
        : r.reason === 'locked_now' ? 'Too many wrong codes. Verification is locked for 5 minutes.'
          : `That code does not match. ${r.left} attempt${r.left === 1 ? '' : 's'} left.`);
  };
  return <Sheet visible title="Verify arrival" onClose={onClose} footer={<Btn block glyph="check" label="Verify and mark arrived" loading={busy} onPress={() => void submit()}/>}>
    {target ? <Card flat><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, color: palette.text }}>{target.name}</Text><CodeTag>{target.token}</CodeTag></View>
      <Text style={type.caption}>{target.service.name} · {br?.salon ?? ''}</Text></Card>
      : me?.role === 'owner' && branches.length > 1 ? <Picker label="Branch" value={branch} options={branches.map(x => ({ value: x.id, label: x.name }))} onChange={setBranch}/> : null}
    {!!br?.verifyLockedMinutes && <Note glyph="lock">Verification at {shortBranch(br.name)} is locked for {br.verifyLockedMinutes} min after five wrong codes.</Note>}
    <Field label="Customer's 6-digit arrival code" value={code} onChangeText={t => { setCode(t.replace(/\D/g, '').slice(0, 6)); setError(null); }} error={error}
      keyboardType="number-pad" inputMode="numeric" maxLength={6} autoFocus autoComplete="off" onSubmitEditing={() => void submit()}
      inputStyle={{ fontFamily: fonts.headBold, fontSize: 28, letterSpacing: 8, textAlign: 'center' }}/>
    <Text style={type.caption}>The customer sees this code on their phone. The public token (UN…) cannot verify arrival. Five wrong codes lock verification for 5 minutes.</Text>
  </Sheet>;
}

function WalkinSheet({ onClose }: { onClose: () => void }) {
  const { me, board, sel, run } = useBusiness();
  const branches = board?.branches ?? [];
  const [branch, setBranch] = useState(me?.role === 'owner' && sel !== 'all' ? sel : (me?.branch?.id ?? branches[0]?.id ?? ''));
  const [name, setName] = useState('');
  const br = branches.find(x => x.id === branch);
  const [service, setService] = useState(br?.services[0]?.id ?? '');
  const [barber, setBarber] = useState(me?.role === 'barber' ? me.staffId : 'any');
  const [busy, setBusy] = useState(false);
  const barbers = (board?.barbers ?? []).filter(x => x.branchId === branch && x.status !== 'off');
  const submit = async () => {
    if (!service) return;
    setBusy(true);
    const r = await run(() => staffApi.walkin({ branch, name: name.trim(), service, barber }), e => `${e.name} added to ${br?.name ?? 'the queue'} as ${e.token}.`);
    setBusy(false);
    if (r) onClose();
  };
  return <Sheet visible title="Add walk-in" onClose={onClose} footer={<Btn block label={`Add to ${br ? shortBranch(br.name) : ''} queue`} loading={busy} disabled={!service} onPress={() => void submit()}/>}>
    {me?.role === 'owner' ? <Picker label="Branch" value={branch} options={branches.map(x => ({ value: x.id, label: x.name }))} onChange={v => { setBranch(v); setService(branches.find(x => x.id === v)?.services[0]?.id ?? ''); setBarber('any'); }}/>
      : br && <Pill label={br.name}/>}
    <Field label="Customer name" optional value={name} onChangeText={setName} maxLength={30} placeholder="Leave empty for an anonymous guest" autoFocus/>
    <Picker label="Service" value={service} options={(br?.services ?? []).map(v => ({ value: v.id, label: v.name }))} onChange={setService}/>
    <Picker label="Assign barber" value={barber} options={[{ value: 'any', label: 'Any available barber' }, ...barbers.map(x => ({ value: x.id, label: `${x.name}${x.status === 'break' ? ' (on break)' : ''}` }))]} onChange={setBarber}/>
    <Text style={type.caption}>Walk-ins are checked in immediately. No verification code is needed.</Text>
  </Sheet>;
}

function RefSheet({ entry, branch, onClose }: { entry: Entry; branch: string; onClose: () => void }) {
  const { styleById } = useBusiness();
  const st = styleById(entry.hairstyle?.id);
  const [photo, setPhoto] = useState<Photo | null>(null);
  useEffect(() => {
    if (!entry.hasPhoto) return;
    let live = true;
    void staffApi.photo(entry.id).then(p => { if (live) setPhoto(p); }, () => {});
    return () => { live = false; };
  }, [entry.id, entry.hasPhoto]);
  return <Sheet visible title={`${entry.name} · ${entry.token}`} onClose={onClose}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Pill label={shortBranch(branch)}/><Pill tone="grey" label={entry.service.name}/></View>
    <StyleReference entry={entry} style={st} pill/>
    {photo && <View style={{ gap: 6 }}><Text style={type.eyebrow}>Customer&apos;s own photo</Text>
      <Image source={{ uri: `data:${photo.mime};base64,${photo.data}` }} accessibilityLabel="Customer photo" style={{ width: '100%', aspectRatio: 4 / 5, maxHeight: 420, borderRadius: 14 }} resizeMode="cover"/></View>}
    {!!entry.notes && <Card flat><Text style={type.eyebrow}>Customer instructions</Text><Text style={[type.small, { color: palette.text }]}>{entry.notes}</Text></Card>}
  </Sheet>;
}

/** Selected hairstyle with its angle gallery, description and styling instructions. */
export function StyleReference({ entry, style, empty = 'The customer did not select a hairstyle.', pill = false }: { entry: Entry; style: ReturnType<ReturnType<typeof useBusiness>['styleById']>; empty?: string; pill?: boolean }) {
  if (!entry.hairstyle) return <Text style={type.small}>{empty}</Text>;
  return <View style={{ gap: 10 }}>
    <View style={{ gap: 4 }}><Text style={type.h3}>{entry.hairstyle.name}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {pill && <Pill label={entry.hairstyle.category}/>}
        <Text style={type.caption}>{pill ? '' : `${entry.hairstyle.category} · `}{style ? `${style.images.length} photo${style.images.length === 1 ? '' : 's'}${pill ? ' · ' : ': '}swipe or tap an angle` : 'Loading photos'}</Text>
      </View></View>
    {style ? <Gallery style={style}/> : <StylePhoto style={entry.hairstyle}/>}
    {!!style?.description && <Text style={type.small}>{style.description}</Text>}
    {!!style?.how && <Card flat><Text style={type.eyebrow}>Styling instructions</Text><Text style={[type.small, { color: palette.text, marginTop: 4 }]}>{style.how}</Text></Card>}
    {entry.styleChange && <Note glyph="alert">Customer changed style at {fmtT(entry.styleChange.at)}: {entry.styleChange.from ?? 'none'} to {entry.styleChange.to ?? 'none'}.</Note>}
  </View>;
}

const METHODS = [{ value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }, { value: 'transfer', label: 'Bank transfer' }];
function CompleteSheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { run, setTab, me } = useBusiness();
  const [amount, setAmount] = useState(String(Math.round(entry.price.agreed ?? 0)));
  const [method, setMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const n = Number(amount);
    if (amount.trim() === '' || !Number.isFinite(n) || n < 0) { setError('Enter the amount collected.'); return; }
    setBusy(true);
    const r = await run(() => staffApi.complete(entry.id, Math.round(n), method, notes.trim()), `Completed ${entry.name}. ${LKR(n)} recorded. Groomio commission ${LKR(me?.business.commission ?? 30)}.`);
    setBusy(false);
    if (r) { onClose(); setTab('my'); }
  };
  const row = (l: string, v: string) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={type.small}>{l}</Text><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 13, color: palette.text }}>{v}</Text></View>;
  return <Sheet visible title="Complete service" onClose={onClose} footer={<Btn block glyph="check" label={`Confirm and record ${LKR(Number(amount) || 0)}`} loading={busy} onPress={() => void submit()}/>}>
    <Card flat style={{ gap: 6, backgroundColor: palette.tealLight, borderColor: palette.tealBorder }}>
      {row('Customer', entry.name)}{row('Queue code', entry.token)}{row('Service', entry.service.name)}
      {row('Advertised starting price', `From ${LKR(entry.price.start)}`)}{row('Agreed final price', LKR(entry.price.agreed))}
    </Card>
    <Field label="Actual amount collected (LKR)" value={amount} onChangeText={t => { setAmount(t.replace(/[^\d]/g, '')); setError(null); }} error={error} keyboardType="number-pad" inputMode="numeric"/>
    <Picker label="Payment method" value={method} options={METHODS} onChange={setMethod}/>
    <Field label="Notes" optional value={notes} onChangeText={setNotes} maxLength={120} multiline placeholder="e.g. Customer tipped separately"/>
  </Sheet>;
}

function CancelServiceSheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { run, setTab } = useBusiness();
  const go = async (requeue: boolean) => {
    const r = await run(() => staffApi.cancelService(entry.id, requeue), requeue ? 'Customer returned to the queue.' : 'Queue entry cancelled.');
    if (r) { onClose(); setTab('my'); }
  };
  return <Sheet visible title="Cancel service" onClose={onClose}>
    <Text style={type.body}>What should happen to <Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>{entry.name}</Text> ({entry.token})?</Text>
    <Btn block label="Return to the queue" onPress={() => void go(true)}/>
    <Btn block variant="danger" label="Cancel the queue entry" onPress={() => void go(false)}/>
    <Btn block variant="soft" label="Keep serving" onPress={onClose}/>
  </Sheet>;
}
