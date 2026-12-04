// Owner dashboard (also the manager's branch overview), Branches, Staff and Services
// (prototype bDash, bBranches, bStaff, bServices and their forms).
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Icon } from '@customer/components/Icon';
import { Avatar, Btn, Card, Field, Note, Pill, Sheet, Toggle } from '@customer/components/kit';
import { staffApi } from '@/lib/staff/api';
import { isLive, ROLE_LABEL, STATUS_LABEL, type Availability, type Branch, type Dashboard, type ServiceRow, type StaffMember } from '@/lib/staff/types';
import { useBusiness } from '@/providers/BusinessProvider';
import { fonts, palette, type } from '@/theme';
import { BarChart, CountUp } from '../charts';
import { CodeTag, Grid, HoursFields, IconTile, LKR, Muted, Picker, RolePill, SecHead, Stat, shortBranch, statPill, statusTone } from '../biz';
import { LocationField, type SalonPoint } from '../location/LocationField';

/** Loads an owner view, and reloads it whenever the live queue board refreshes. */
function useOwnerData<T>(load: () => Promise<T>, key: string) {
  const { board } = useBusiness();
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; });
  const [data, setData] = useState<{ key: string; value: T } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tick = board?.serverNow;
  useEffect(() => {
    let live = true;
    void loadRef.current().then(v => { if (live) { setData({ key, value: v }); setError(null); } }, (e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [key, tick]);
  return { value: data?.key === key ? data.value : null, error, set: (v: T) => setData({ key, value: v }) };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+?[0-9 ]{7,20}$/;
const hoursError = (o: string, c: string) => !TIME.test(o) || !TIME.test(c) ? 'Choose the opening and closing times.' : c <= o ? 'Closing time must be after opening time.' : null;

// Getting started -------------------------------------------------------------------------
/** Shown instead of a tab's content while the owner has no salon yet. */
export function NoSalonYet({ what }: { what: string }) {
  const { me } = useBusiness();
  const [adding, setAdding] = useState(false);
  return <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
    <IconTile name="building" size={64}/>
    <Text accessibilityRole="header" style={[type.h3, { textAlign: 'center' }]}>Add your first salon</Text>
    <Text style={[type.small, { textAlign: 'center', maxWidth: 420 }]}>{what}</Text>
    {me?.role === 'owner' && <Btn glyph="plus" label="Add your salon" onPress={() => setAdding(true)}/>}
    {adding && <AddBranchSheet onClose={() => setAdding(false)}/>}
  </Card>;
}

/** The owner's setup checklist, until they have a salon and a barber. Every step is optional. */
function GetStarted() {
  const { board, setTab } = useBusiness();
  const [adding, setAdding] = useState(false);
  if (!board) return null;
  const salon = board.branches.length > 0, barber = board.barbers.length > 0;
  if (salon && barber) return null;
  const steps = [
    { done: salon, title: 'Add your salon', sub: 'Pin it on the map. Customers can find it and join your queue straight away.', label: 'Add salon', go: () => setAdding(true), ready: true },
    { done: false, title: 'Check services and prices', sub: 'Your salon starts with the standard menu. Change starting prices or add your own services.', label: 'Open services', go: () => setTab('services'), ready: salon },
    { done: barber, title: 'Add your barbers', sub: 'Each barber gets their own sign-in with the email you add.', label: 'Add staff', go: () => setTab('staff'), ready: salon },
  ];
  return <Card style={{ gap: 12, borderColor: palette.tealBorder, backgroundColor: palette.tealLight }}>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={type.h3}>Get started</Text>
      <Text style={type.small}>Set up at your own pace. You can change everything later.</Text>
    </View>
    {steps.map((x, i) => <View key={x.title} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: palette.white, opacity: x.ready ? 1 : 0.6 }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: x.done ? palette.teal : palette.tealLight }}>
        {x.done ? <Icon name="check" size="sm" color="#fff"/> : <Text style={{ fontFamily: fonts.extrabold, fontSize: 13, color: palette.teal }}>{i + 1}</Text>}
      </View>
      <View style={{ flex: 1, minWidth: 170, gap: 2 }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, color: palette.text, textDecorationLine: x.done ? 'line-through' : 'none' }}>{x.title}</Text>
        <Text style={type.caption}>{x.ready ? x.sub : 'Add your salon first.'}</Text>
      </View>
      {!x.done && x.ready && <Btn size="sm" variant={i === 0 || i === 2 ? 'primary' : 'soft'} label={x.label} onPress={x.go}/>}
    </View>)}
    {adding && <AddBranchSheet onClose={() => setAdding(false)}/>}
  </Card>;
}

// Dashboard ------------------------------------------------------------------------------
export function DashboardTab() {
  const { me, sel, setSel } = useBusiness();
  const { width } = useWindowDimensions();
  const { board } = useBusiness();
  const { value: d, error } = useOwnerData<Dashboard>(() => staffApi.dashboard(sel), `dash:${sel}:${me?.staffId}`);
  const own = me?.role === 'owner';
  if (own && board && !board.branches.length) return <>
    <Note glyph="shield">Welcome, {me?.name.split(' ')[0]}. {me?.business.name} is ready. Add your salon so customers can find you.</Note>
    <GetStarted/>
  </>;
  if (!d) return <Muted center>{error ?? 'Loading the dashboard…'}</Muted>;
  const T = (k: 'customers' | 'remote' | 'walkin' | 'waiting' | 'completed' | 'salesToday' | 'salesMonth' | 'activeBarbers') => d.branches.reduce((a, x) => a + Number(x[k]), 0);
  const multi = d.branches.length > 1;
  const K: [string, number, 'users' | 'coin' | 'check' | 'scissors' | 'clock' | 'chart', string?][] = [
    ['Total customers today', T('customers'), 'users'], ['Total recorded sales', T('salesToday'), 'coin', 'LKR '], ['Completed services', T('completed'), 'check'],
    ['Active barbers', T('activeBarbers'), 'scissors'], ['Customers waiting', T('waiting'), 'clock'], ['Sales this month', T('salesMonth'), 'chart', 'LKR '],
  ];
  // As the prototype's grid (repeat(auto-fit, minmax(190px, 1fr))): one card per row on a phone.
  const inner = Math.min(width, 820) - 28;
  const cols = Math.max(1, Math.floor((inner + 12) / (190 + 12)));
  const short = (n: string) => n.replace(/\s+Branch$/, '').slice(0, 6);
  const top = (k: 'salesToday' | 'customers') => d.branches.reduce((bi, x, i, all) => Number(x[k]) > Number(all[bi]![k]) ? i : bi, 0);
  const empty = !d.branches.some(x => Number(x.customers) || Number(x.salesMonth)) && !d.week.some(w => Number(w.sales));
  return <>
    {own && <GetStarted/>}
    <Note glyph="shield">Live data for {me?.business.name}. Figures start at zero and grow as you record real services.</Note>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{K.map(([l, v, ic, pre]) => <Card key={l} style={{ flexBasis: cols === 1 ? '100%' : `${100 / cols - 3}%`, flexGrow: 1 }}>
      <View style={{ position: 'absolute', right: 12, top: 12, opacity: 0.7 }}><Icon name={ic} color={palette.teal}/></View>
      <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 12, lineHeight: 17, color: palette.text2, paddingRight: 28 }}>{l}</Text>
      <CountUp id={`${me?.staffId}:${sel}:${l}`} value={v} prefix={pre} style={{ fontFamily: fonts.headBold, fontSize: 22, lineHeight: 28, color: palette.text, marginTop: 4 }}/>
    </Card>)}</View>
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text style={[type.h3, { flexShrink: 1 }]}>{multi ? 'Branch-wise performance' : 'Branch performance'}</Text>{multi && own && <Text style={[type.caption, { flexShrink: 1, textAlign: 'right' }]}>Tap a branch to open it</Text>}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <Row head cells={['Branch', 'Customers', 'Remote', 'Walk-in', 'Waiting', 'Completed', 'Sales today', 'Sales month', 'Active barbers']}/>
          {d.branches.map(x => <Row key={x.id} onPress={own && multi ? () => setSel(x.id) : undefined}
            cells={[x.name, x.customers, x.remote, x.walkin, x.waiting, x.completed, LKR(x.salesToday), LKR(x.salesMonth), x.activeBarbers]}/>)}
          {d.branches.length === 0 && <Text style={[type.small, { padding: 18 }]}>No branches yet.</Text>}
          {multi && <Row total cells={['All branches', T('customers'), T('remote'), T('walkin'), T('waiting'), T('completed'), LKR(T('salesToday')), LKR(T('salesMonth')), T('activeBarbers')]}/>}
        </View>
      </ScrollView>
    </Card>
    {!empty && <>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={type.h3}>Sales, last 7 days</Text><Pill tone="grey" label="LKR"/></View>
        <BarChart label="Sales for the last 7 days" format={LKR} values={d.week.map(w => Number(w.sales))}
          labels={d.week.map(w => new Date(`${w.day}T12:00:00`).toLocaleDateString('en', { weekday: 'short' }))}/>
      </Card>
      <Card style={{ gap: 10 }}>
        <Text style={type.h3}>{multi ? 'Revenue by branch (today)' : 'Live queue'}</Text>
        {multi ? <BarChart label="Revenue by branch" height={170} format={LKR} highlight={top('salesToday')} values={d.branches.map(x => Number(x.salesToday))} labels={d.branches.map(x => short(x.name))}/>
          : <View style={{ gap: 10 }}>
            {d.live.map(e => <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CodeTag>{e.token}</CodeTag>
              <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 12, color: palette.text }} numberOfLines={2}>{e.name}<Text style={{ color: palette.text2, fontFamily: fonts.medium }}> · {e.service}</Text></Text>
              {statPill(e.status)}
            </View>)}
            {!d.live.length && <Text style={type.small}>The queue is empty.</Text>}
          </View>}
      </Card>
      {multi && <Card style={{ gap: 10 }}>
        <Text style={type.h3}>Branch-wise customer activity (today)</Text>
        <BarChart label="Customers by branch" height={170} highlight={top('customers')} values={d.branches.map(x => Number(x.customers))} labels={d.branches.map(x => short(x.name))}/>
      </Card>}
    </>}
  </>;
}

function Row({ cells, head = false, total = false, onPress }: { cells: (string | number)[]; head?: boolean; total?: boolean; onPress?: () => void }) {
  const content = cells.map((c, i) => <Text key={i} numberOfLines={1} style={[{ width: i === 0 ? 150 : 104, paddingHorizontal: 10, paddingVertical: head ? 8 : 10, fontSize: 13, color: palette.text, fontFamily: i === 0 || total ? fonts.bold : fonts.medium },
    head && { fontFamily: fonts.extrabold, fontSize: 10.5, letterSpacing: 0.8, textTransform: 'uppercase', color: palette.steel }]}>{c}</Text>);
  const style = [{ flexDirection: 'row' as const, borderBottomWidth: 1, borderBottomColor: palette.line }, total && { backgroundColor: palette.tealLight }];
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${cells[0]}`} onPress={onPress} style={style}>{content}</Pressable> : <View style={style}>{content}</View>;
}

// Branches --------------------------------------------------------------------------------
export function BranchesTab() {
  const { board, setSel, setTab } = useBusiness();
  const [edit, setEdit] = useState<Branch | null>(null);
  const [adding, setAdding] = useState(false);
  const { value: staff } = useOwnerData<StaffMember[]>(() => staffApi.staffList(), 'staff');
  const { value: dash } = useOwnerData<Dashboard>(() => staffApi.dashboard('all'), 'dash:all');
  if (!board) return <Muted center>Loading branches…</Muted>;
  if (!board.branches.length) return <NoSalonYet what="Each salon (branch) has its own listing in the customer app, with its own queue, staff, prices and hours. Pin it on the map and it goes live at once."/>;
  return <>
    <SecHead title="Branches" sub="Each branch is its own salon listing with its own queue, staff, prices, hours, contact and expenses."
      right={<Btn glyph="plus" label="Add branch" onPress={() => setAdding(true)}/>}/>
    {board.branches.map(br => <Card key={br.id} style={{ gap: 10 }} testID={`branch-${br.slug}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text style={[type.h3, { flex: 1 }]}>{br.name}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {br.status !== 'active' && <Pill tone="warn" label={br.status === 'suspended' ? 'Suspended' : 'Not listed'}/>}
          <Pill tone={br.open ? 'ok' : 'grey'} label={br.open ? 'Open' : 'Closed'}/>
        </View>
      </View>
      <Line icon="pin" text={br.address}/><Line icon="phone" text={br.phone}/>
      <Line icon="clock" text={`${br.opensAt} – ${br.closesAt} · arrival window ${br.window} min`}/>
      <Grid cols={3}>
        <Stat small value={board.entries.filter(e => e.branchId === br.id && isLive(e.status)).length} label="In queue"/>
        <Stat small value={(staff ?? []).filter(s => s.branchId === br.id).length} label="Staff"/>
        <Stat small value={Math.round(Number(dash?.branches.find(x => x.id === br.id)?.salesToday ?? 0)).toLocaleString('en-US')} label="Sales today"/>
      </Grid>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn size="sm" variant="soft" glyph="edit" label="Edit details" accessibilityLabel={`Edit details: ${br.name}`} onPress={() => setEdit(br)}/>
        <Btn size="sm" variant="ghost" label="Open dashboard" onPress={() => { setSel(br.id); setTab('dash'); }}/>
      </View>
    </Card>)}
    {edit && <BranchSheet branch={edit} onClose={() => setEdit(null)}/>}
    {adding && <AddBranchSheet onClose={() => setAdding(false)}/>}
  </>;
}
const Line = ({ icon, text }: { icon: 'pin' | 'phone' | 'clock'; text: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name={icon} size="sm" color={palette.steel}/><Text style={[type.small, { color: palette.text, flex: 1 }]}>{text}</Text></View>;

function BranchSheet({ branch, onClose }: { branch: Branch; onClose: () => void }) {
  const { run } = useBusiness();
  const [f, setF] = useState({ address: branch.address, phone: branch.phone, opensAt: branch.opensAt, closesAt: branch.closesAt, window: String(branch.window), accepting: branch.accepting, latePolicy: branch.latePolicy as string });
  const [pin, setPin] = useState<SalonPoint | null>(branch.latitude != null && branch.longitude != null ? { latitude: Number(branch.latitude), longitude: Number(branch.longitude) } : null);
  const [moved, setMoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (f.address.trim().length < 4) { setError('Enter the salon address.'); return; }
    if (!PHONE.test(f.phone.trim())) { setError('Enter a valid contact number.'); return; }
    const bad = hoursError(f.opensAt, f.closesAt);
    if (bad) { setError(bad); return; }
    const w = Number(f.window);
    if (!(w >= 5 && w <= 90)) { setError('The arrival deadline must be between 5 and 90 minutes.'); return; }
    const r = await run(() => staffApi.updateBranch({ branch: branch.id, ...f, address: f.address.trim(), phone: f.phone.trim(), window: w, ...(moved && pin ? pin : {}) }), `${branch.name} updated.`);
    if (r) onClose();
  };
  return <Sheet visible title={`Edit ${branch.name}`} onClose={onClose} footer={<Btn block label="Save branch" onPress={() => void save()}/>}>
    <LocationField value={pin} place={f.address} onChange={(p, place) => { setPin(p); setMoved(true); if (place?.address) setF(x => ({ ...x, address: place.address })); }}/>
    <Field label="Address" value={f.address} onChangeText={v => setF({ ...f, address: v })} maxLength={160}/>
    <Field label="Contact number" value={f.phone} onChangeText={v => setF({ ...f, phone: v })} keyboardType="phone-pad"/>
    <HoursFields opensAt={f.opensAt} closesAt={f.closesAt} onChange={h => setF({ ...f, ...h })}/>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
      <Field style={{ flex: 1 }} label="Arrival deadline (minutes)" value={f.window} onChangeText={v => setF({ ...f, window: v.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric"/>
      <Picker style={{ flex: 1 }} label="Status" value={f.accepting ? 'open' : 'closed'} options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} onChange={v => setF({ ...f, accepting: v === 'open' })}/>
    </View>
    <Picker label="If a customer is late" value={f.latePolicy} options={[{ value: 'expire', label: 'Release their place (they can rejoin)' }, { value: 'moveback', label: 'Move to the end once, then release' }]} onChange={v => setF({ ...f, latePolicy: v })}/>
    {error && <Text accessibilityRole="alert" style={[type.caption, { color: palette.badInk }]}>{error}</Text>}
  </Sheet>;
}

export function AddBranchSheet({ onClose }: { onClose: () => void }) {
  const { run, board, me } = useBusiness();
  const first = !board?.branches.length;
  const [f, setF] = useState({ name: '', address: '', phone: '', opensAt: '09:00', closesAt: '20:00' });
  const [pin, setPin] = useState<SalonPoint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!pin) { setError('Pin the salon on the map.'); return; }
    if (f.name.trim().length < 2) { setError(first ? 'Enter the area or branch name.' : 'Enter the branch name.'); return; }
    if (f.address.trim().length < 4) { setError('Enter the salon address.'); return; }
    if (!PHONE.test(f.phone.trim()) || f.phone.replace(/\D/g, '').length < 9) { setError('Enter a valid contact number.'); return; }
    const bad = hoursError(f.opensAt, f.closesAt);
    if (bad) { setError(bad); return; }
    setError(null); setBusy(true);
    const r = await run(() => staffApi.addBranch({ ...f, name: f.name.trim(), address: f.address.trim(), phone: f.phone.trim(), ...pin }), x => `${x.salon} is live. Customers can find it now.`);
    setBusy(false);
    if (r) onClose();
  };
  const label = first ? 'Add your salon' : 'Add branch';
  return <Sheet visible title={label} onClose={onClose} footer={<Btn block label={label} loading={busy} onPress={() => void save()}/>}>
    <Text style={type.small}>{first ? 'Your salon is listed in the customer app as soon as you add it. It starts with the standard service menu, which you can change in Services.'
      : 'The new branch is listed as its own salon with its own queue, staff, prices and records. It copies your first branch\'s service list.'}</Text>
    <LocationField value={pin} place={f.address} onChange={(p, place) => {
      setPin(p); setError(null);
      if (place) setF(x => ({ ...x, address: x.address.trim() ? x.address : place.address, name: x.name.trim() ? x.name : place.area }));
    }}/>
    <Field label={first ? 'Area or branch name' : 'Branch name'} value={f.name} onChangeText={v => setF({ ...f, name: v })} placeholder="e.g. Kandy" maxLength={40}
      hint={f.name.trim() ? `Customers see "${me?.business.name} — ${f.name.trim().replace(/\s+Branch$/i, '')}".` : undefined}/>
    <Field label="Address" value={f.address} onChangeText={v => setF({ ...f, address: v })} maxLength={160}/>
    <Field label="Contact number" value={f.phone} onChangeText={v => setF({ ...f, phone: v })} keyboardType="phone-pad" placeholder="081 234 5678"/>
    <HoursFields opensAt={f.opensAt} closesAt={f.closesAt} onChange={h => setF({ ...f, ...h })}/>
    {error && <Text accessibilityRole="alert" style={[type.caption, { color: palette.badInk }]}>{error}</Text>}
  </Sheet>;
}

// Staff -----------------------------------------------------------------------------------
export function StaffTab() {
  const { board } = useBusiness();
  const { value: staff, error, set } = useOwnerData<StaffMember[]>(() => staffApi.staffList(), 'staff');
  const [edit, setEdit] = useState<StaffMember | 'new' | null>(null);
  const [moving, setMoving] = useState<StaffMember | null>(null);
  if (board && !board.branches.length) return <NoSalonYet what="Staff work at a salon. Add your salon first, then add your barbers, managers and receptionists here."/>;
  if (!board || !staff) return <Muted center>{error ?? 'Loading staff…'}</Muted>;
  return <>
    <SecHead title="Staff management" sub="Transfer staff between branches. Their queue access follows the branch." right={<Btn glyph="plus" label="Add staff" onPress={() => setEdit('new')}/>}/>
    {board.branches.map(br => { const people = staff.filter(s => s.branchId === br.id); return <Card key={br.id} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}><Text style={type.h3}>{br.name}</Text><Pill tone="grey" label={`${people.length} staff`}/></View>
      {people.map(s => <View key={s.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.line }}>
        <Avatar name={s.name} size={38} color={palette.teal}/>
        <View style={{ flex: 1, minWidth: 150, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 12.5, color: palette.text }}>{s.name}</Text><RolePill role={s.role}/></View>
          <Text style={type.caption}>{[s.specialty, s.email].filter(Boolean).join(' · ')}{s.email ? (s.linked ? ' · signed in' : ' · invite pending') : ''}</Text>
        </View>
        <Pill tone={statusTone(s.status)} label={STATUS_LABEL[s.status]}/>
        <Btn size="sm" variant="soft" glyph="edit" label="Edit" accessibilityLabel={`Edit ${s.name}`} onPress={() => setEdit(s)}/>
        <Btn size="sm" variant="ghost" glyph="swap" label="Transfer" accessibilityLabel={`Transfer ${s.name}`} onPress={() => setMoving(s)}/>
      </View>)}
      {!people.length && <Text style={type.small}>No staff at this branch yet.</Text>}
    </Card>; })}
    {edit && <StaffSheet member={edit === 'new' ? null : edit} branches={board.branches} onClose={() => setEdit(null)} onSaved={set}/>}
    {moving && <TransferSheet member={moving} branches={board.branches} onClose={() => setMoving(null)} onSaved={set}/>}
  </>;
}

function StaffSheet({ member, branches, onClose, onSaved }: { member: StaffMember | null; branches: Branch[]; onClose: () => void; onSaved: (s: StaffMember[]) => void }) {
  const { run, sel } = useBusiness();
  const [f, setF] = useState({ name: member?.name ?? '', role: member?.role ?? 'barber', status: (member?.status ?? 'available') as Availability, specialty: member?.specialty ?? '',
    branch: member?.branchId ?? (sel !== 'all' ? sel : branches[0]?.id ?? ''), email: member?.email ?? '' });
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (f.name.trim().length < 2) { setError('Enter the staff member’s name.'); return; }
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) { setError('Enter a valid email address.'); return; }
    const r = await run(() => staffApi.saveStaff({ ...(member ? { id: member.id } : { branch: f.branch }), name: f.name.trim(), role: f.role, status: f.status, specialty: f.specialty.trim(), email: f.email.trim() }),
      member ? 'Staff details saved.' : `${f.name.trim()} added${f.email.trim() ? '. They can sign in with that email.' : '.'}`);
    if (r) { onSaved(r); onClose(); }
  };
  const remove = async () => { if (!member) return; const r = await run(() => staffApi.removeStaff(member.id), `${member.name} removed.`); if (r) { onSaved(r); onClose(); } };
  return <Sheet visible title={member ? 'Edit staff member' : 'Add staff member'} onClose={onClose} footer={<>
    <Btn block label={member ? 'Save changes' : 'Add staff member'} onPress={() => void save()}/>
    {member && <Btn block variant="danger" label="Remove from staff" onPress={() => void remove()}/>}
  </>}>
    <Field label="Name" value={f.name} onChangeText={v => setF({ ...f, name: v })} maxLength={40}/>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Picker style={{ flex: 1 }} label="Role" value={f.role} options={(['barber', 'manager', 'receptionist'] as const).map(r => ({ value: r, label: ROLE_LABEL[r] }))} onChange={v => setF({ ...f, role: v })}/>
      <Picker style={{ flex: 1 }} label="Availability" value={f.status} options={(['available', 'break', 'off'] as const).map(v => ({ value: v, label: STATUS_LABEL[v] }))} onChange={v => setF({ ...f, status: v })}/>
    </View>
    <Field label="Specialty / title" value={f.specialty} onChangeText={v => setF({ ...f, specialty: v })} maxLength={50}/>
    {!member && <Picker label="Branch" value={f.branch} options={branches.map(x => ({ value: x.id, label: x.name }))} onChange={v => setF({ ...f, branch: v })}/>}
    <Field label="Sign-in email" optional={!!member?.linked} value={f.email} onChangeText={v => setF({ ...f, email: v })} editable={!member?.linked} autoCapitalize="none" keyboardType="email-address"
      hint={member?.linked ? 'This staff member has signed in. Their email is part of their Groomio account.' : 'They create their own Groomio password, then sign in to the Business app with this email.'}/>
    {error && <Text accessibilityRole="alert" style={[type.caption, { color: palette.badInk }]}>{error}</Text>}
  </Sheet>;
}

function TransferSheet({ member, branches, onClose, onSaved }: { member: StaffMember; branches: Branch[]; onClose: () => void; onSaved: (s: StaffMember[]) => void }) {
  const { run } = useBusiness();
  const others = branches.filter(x => x.id !== member.branchId);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const from = branches.find(x => x.id === member.branchId);
  const go = async () => {
    const r = await run(() => staffApi.transfer(member.id, to), `${member.name} transferred to ${branches.find(x => x.id === to)?.name ?? 'the branch'}.`);
    if (r) { onSaved(r); onClose(); }
  };
  return <Sheet visible title={`Transfer ${member.name}`} onClose={onClose} footer={<Btn block glyph="swap" label="Confirm transfer" disabled={!to} onPress={() => void go()}/>}>
    <Text style={type.small}>Currently at <Text style={{ flexShrink: 1, fontFamily: fonts.bold, color: palette.text }}>{from?.name}</Text>. Their waiting assignments there return to &quot;any barber&quot;. Completed services and sales stay with {from ? shortBranch(from.name) : 'that branch'}.</Text>
    {others.length ? <Picker label="Move to branch" value={to} options={others.map(x => ({ value: x.id, label: x.name }))} onChange={setTo}/> : <Text style={type.small}>Add another branch first.</Text>}
  </Sheet>;
}

// Services --------------------------------------------------------------------------------
export function ServicesTab() {
  const { board, run } = useBusiness();
  const { value: rows, error, set } = useOwnerData<ServiceRow[]>(() => staffApi.services(), 'services');
  const [edit, setEdit] = useState<ServiceRow | 'new' | null>(null);
  if (board && !board.branches.length) return <NoSalonYet what="Prices are set per salon. Add your salon first: it starts with the standard menu, which you can change here."/>;
  if (!board || !rows) return <Muted center>{error ?? 'Loading services…'}</Muted>;
  const brs = board.branches;
  const apply = async (task: () => Promise<ServiceRow[]>, msg?: string) => { const r = await run(task, msg); if (r) set(r); };
  return <>
    <SecHead title="Services and starting prices" sub='Set a starting price per branch. Customers see it as "From LKR x" in the service menu only.' right={<Btn glyph="plus" label="Add service" onPress={() => setEdit('new')}/>}/>
    <Note glyph="alert">Prices shown are minimum starting prices. Actual charges depend on the service and style selected.</Note>
    <Card style={{ padding: 6 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: palette.line }}>
            <Text style={[th, { width: 150 }]}>Service</Text>{brs.map(x => <Text key={x.id} style={[th, { width: 170 }]}>{shortBranch(x.name)} (LKR)</Text>)}<Text style={[th, { width: 90 }]}/>
          </View>
          {rows.map(v => <View key={v.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: palette.line }}>
            <View style={{ width: 150, padding: 10 }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 13, color: palette.text }}>{v.name}</Text><Text style={type.caption}>{v.minutes} min</Text></View>
            {brs.map(x => { const p = v.branches[x.id]; return <View key={x.id} style={{ width: 170, padding: 10, opacity: p && !p.enabled ? 0.55 : 1 }}>
              {p ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <PriceInput value={p.price} label={`${v.name} starting price at ${x.name}`} onCommit={n => void apply(() => staffApi.setPrice(x.id, v.id, n), `${v.name} at ${shortBranch(x.name)} now starts from ${LKR(n)}.`)}/>
                <Toggle on={p.enabled} accessibilityLabel={`Enable ${v.name} at ${x.name}`} onChange={() => void apply(() => staffApi.toggleService(x.id, v.id), `${v.name} ${p.enabled ? 'disabled' : 'enabled'} at ${x.name}.`)}/>
              </View> : <Btn size="sm" variant="soft" label="Add" accessibilityLabel={`Add ${v.name} at ${x.name}`} onPress={() => void apply(() => staffApi.addServiceToBranch(x.id, v.id), `${v.name} added at ${x.name}.`)}/>}
            </View>; })}
            <View style={{ width: 90, padding: 10 }}><Btn size="sm" variant="soft" glyph="edit" label="Edit" accessibilityLabel={`Edit ${v.name}`} onPress={() => setEdit(v)}/></View>
          </View>)}
        </View>
      </ScrollView>
      {!rows.length && <Text style={[type.small, { textAlign: 'center', padding: 14 }]}>No services yet. Tap Add service.</Text>}
    </Card>
    {edit && <ServiceSheet row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={set}/>}
  </>;
}
const th = { paddingHorizontal: 10, paddingVertical: 8, fontFamily: fonts.extrabold, fontSize: 10.5, letterSpacing: 0.8, textTransform: 'uppercase' as const, color: palette.steel };

function PriceInput({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(Math.round(value)));
  const [base, setBase] = useState(value);
  const sent = useRef<number | null>(null);
  if (base !== value) { setBase(value); setText(String(Math.round(value))); }
  // Enter and the blur that follows both commit; send each new price once.
  const commit = () => {
    const n = Math.round(Number(text));
    if (text === '' || !Number.isFinite(n) || n < 0) { setText(String(Math.round(value))); return; }
    if (n === Math.round(value) || n === sent.current) return;
    sent.current = n;
    onCommit(n);
  };
  return <TextInput accessibilityLabel={label} value={text} onChangeText={t => setText(t.replace(/\D/g, ''))} onBlur={commit} onSubmitEditing={commit} keyboardType="number-pad" inputMode="numeric"
    style={{ width: 100, borderWidth: 1.5, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, fontFamily: fonts.medium, fontSize: 14, color: palette.text, backgroundColor: palette.white, outlineStyle: 'none' } as object}/>;
}

function ServiceSheet({ row, onClose, onSaved }: { row: ServiceRow | null; onClose: () => void; onSaved: (r: ServiceRow[]) => void }) {
  const { run } = useBusiness();
  const [f, setF] = useState({ name: row?.name ?? '', minutes: String(row?.minutes ?? 20), price: '800' });
  const save = async () => {
    const r = await run(() => staffApi.saveService({ ...(row ? { id: row.id } : { price: Number(f.price) }), name: f.name.trim(), minutes: Number(f.minutes) }), row ? 'Service updated.' : 'Service added to your branches.');
    if (r) { onSaved(r); onClose(); }
  };
  return <Sheet visible title={row ? 'Edit service' : 'Add service'} onClose={onClose} footer={<Btn block label={row ? 'Save changes' : 'Add service'} onPress={() => void save()}/>}>
    <Field label="Service name" value={f.name} onChangeText={v => setF({ ...f, name: v })} maxLength={40}/>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Field style={{ flex: 1 }} label="Minutes" value={f.minutes} onChangeText={v => setF({ ...f, minutes: v.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric"/>
      {!row && <Field style={{ flex: 1 }} label="Starts from (LKR)" value={f.price} onChangeText={v => setF({ ...f, price: v.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric"/>}
    </View>
    <Text style={type.caption}>{row ? 'Prices are set per branch in the table.' : 'The service is added to each of your branches with this starting price. Adjust each branch afterwards.'}</Text>
  </Sheet>;
}
