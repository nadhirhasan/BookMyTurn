// Barber personal dashboard and the Currently in service screen (prototype bMy, bServe; Final.md §22, §23).
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Btn, Card, Field, Note, Pill, useToast } from '@customer/components/kit';
import type { Photo } from '@customer/lib/groomio/types';
import { staffApi } from '@/lib/staff/api';
import { STATUS_LABEL, type Entry } from '@/lib/staff/types';
import { useBusiness } from '@/providers/BusinessProvider';
import { fonts, palette, type } from '@/theme';
import { b, CodeTag, EntryCard, Grid, IconTile, LKR, Muted, NowServe, SecHead, Stat, fmtT, shortBranch, statusTone, useNow } from '../biz';
import { StyleReference, useQueueActions } from '../queue-actions';

const mineOrAny = (e: Entry, id: string) => !e.barber || e.barber.id === id;
const NO_ENTRY = { id: '', hasPhoto: false } as Entry;

export function MyQueueTab() {
  const { me, board, skew, run, setTab, myStatus } = useBusiness();
  const toast = useToast();
  const q = useQueueActions();
  const now = useNow();
  if (!board || !me) return <Muted center>Loading your queue…</Muted>;
  const br = board.branches[0];
  const cur = board.entries.find(e => e.status === 'in_service' && e.barber?.id === me.staffId);
  const waiting = board.entries.filter(e => (e.status === 'not_arrived' || e.status === 'arrived' || e.status === 'waiting'));
  const remote = waiting.filter(e => !e.arrived && mineOrAny(e, me.staffId));
  const inshop = waiting.filter(e => e.arrived && mineOrAny(e, me.staffId));
  const served = board.entries.filter(e => e.status === 'completed' && e.barber?.id === me.staffId).length;
  const status = myStatus;
  const setStatus = (v: 'available' | 'break' | 'off', msg: string) => run(() => staffApi.setStatus(v), msg);
  const takeBreak = () => {
    if (status === 'break') return void setStatus('available', 'Welcome back. You are available again.');
    if (cur) return toast('Complete the current service before taking a break.');
    void setStatus('break', 'Break started. No new customers will be assigned.');
  };
  const finish = () => { if (cur) return toast('Complete the current service first.'); void setStatus('off', 'Shift finished.'); };
  return <View style={{ gap: 14 }}>
    <Card style={{ gap: 14 }}>
      <View>
        <Text style={type.eyebrow}>Personal dashboard · {br?.name}</Text>
        <Text accessibilityRole="header" style={type.title}>{me.name}</Text>
        <Pill tone={statusTone(status)} dot label={STATUS_LABEL[status]} style={{ marginTop: 4 }}/>
      </View>
      <Grid cols={3}>
        <Stat value={served} label="Served today"/>
        <Stat value={waiting.length} label="Total branch queue"/>
        <Stat value={remote.length + inshop.length} label="Assigned to you"/>
      </Grid>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn glyph="plus" label="Add walk-in" onPress={q.walkin}/>
        <Btn variant="ghost" glyph="shield" label="Verify arrival" onPress={q.verify}/>
        <Btn variant={status === 'break' ? 'primary' : 'ghost'} glyph="coffee" label={status === 'break' ? 'End break' : 'Take break'}
          onPress={takeBreak}/>
        {status !== 'off' ? <Btn variant="soft" label="Finish for today" onPress={finish}/>
          : <Btn variant="soft" label="Start shift" onPress={() => void setStatus('available', 'Shift started.')}/>}
      </View>
    </Card>
    {(() => { const body = <>
      <Text style={type.eyebrow}>Current customer</Text>
      {cur ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <CodeTag>{cur.token}</CodeTag>
        <View style={{ flex: 1, minWidth: 150 }}><Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 17, color: palette.text }}>{cur.name}</Text>
          <Text style={type.small}>{cur.service.name} · {cur.hairstyle?.name ?? 'No style selected'}</Text></View>
        <Btn label="Open service screen" onPress={() => setTab('serve')}/>
      </View> : <Text style={[type.small, { marginTop: 6 }]}>{status === 'available' ? 'Chair is free. Start the next customer from the lists below.' : 'You are not taking customers right now.'}</Text>}
      </>; return cur ? <NowServe>{body}</NowServe> : <Card>{body}</Card>; })()}
    <SecHead title="Remote customers" sub="Joined from home, not yet arrived" count={remote.length}/>
    <View style={{ gap: 8 }}>{remote.map(e => <EntryCard key={e.id} e={e} now={now} skew={skew} actions={q.actionsFor(e)}/>)}
      {!remote.length && <Muted>No remote customers on the way.</Muted>}</View>
    <SecHead title="Walk-in customers" sub="Physically in the salon (including remote customers who have arrived)" count={inshop.length}/>
    <View style={{ gap: 8 }}>{inshop.map(e => <EntryCard key={e.id} e={e} now={now} skew={skew} actions={q.actionsFor(e)}/>)}
      {!inshop.length && <Muted>Nobody waiting in the salon.</Muted>}</View>
    {q.sheets}
  </View>;
}

export function ServeTab() {
  const { me, board, styleById, setTab } = useBusiness();
  const q = useQueueActions();
  const now = useNow(30000);
  const e = board && me ? board.entries.find(x => x.status === 'in_service' && x.barber?.id === me.staffId) : undefined;
  const photo = useEntryPhoto(e ?? NO_ENTRY);
  if (!board || !me) return <Muted center>Loading…</Muted>;
  if (!e) return <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 36 }}>
    <IconTile name="scissors"/>
    <Text accessibilityRole="header" style={type.section}>No service in progress</Text>
    <Text style={[type.small, { textAlign: 'center', maxWidth: 320 }]}>Start a customer from My queue and this screen opens with their hairstyle reference and price.</Text>
    <Btn label="Go to My queue" onPress={() => setTab('my')}/>
  </Card>;
  const st = styleById(e.hairstyle?.id);
  const br = board.branches.find(x => x.id === e.branchId);
  const mins = e.startedAt ? Math.max(0, Math.floor((now - new Date(e.startedAt).getTime()) / 60000)) : 0;
  return <View style={{ gap: 14 }}>
    <NowServe style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.headBold, fontSize: 13, letterSpacing: 2, color: palette.tealDark }}>CURRENTLY IN SERVICE</Text>
        <Pill dot label="Live"/>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
        <CustomerFace entry={e} photo={photo}/>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={type.eyebrow}>Now serving</Text>
          <Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: 26, lineHeight: 32, color: palette.text }}>{e.name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            <CodeTag>{e.token}</CodeTag><Pill tone={e.type === 'remote' ? 'teal' : 'grey'} label={e.type === 'remote' ? 'Remote' : 'Walk-in'}/>
            {br && <Pill tone="grey" label={shortBranch(br.name)}/>}
          </View>
        </View>
      </View>
      <Grid cols={2}>
        <Stat small value={e.service.name} label="Service"/>
        <Stat small value={e.hairstyle?.name ?? 'None selected'} label="Preferred hairstyle"/>
        <Stat small value={fmtT(e.startedAt)} label={`Started · ${mins} min ago`}/>
        <Stat small value={e.price.agreed != null ? LKR(e.price.agreed) : 'Not agreed yet'} label="Agreed price"/>
      </Grid>
    </NowServe>
    {e.styleChange && <Note glyph="alert"><Text style={{ flexShrink: 1, fontFamily: fonts.bold }}>Customer updated their hairstyle</Text> at {fmtT(e.styleChange.at)} to {e.styleChange.to ?? 'none'} (was {e.styleChange.from ?? 'none'}). The photo below is the latest.</Note>}
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={type.eyebrow}>Hairstyle reference</Text>
        {(e.hairstyle || e.hasPhoto) && <Btn size="sm" variant="soft" glyph="eye" label="Enlarge photo" onPress={() => q.viewRef(e)}/>}
      </View>
      <StyleReference entry={e} style={st} empty="The customer did not select a hairstyle. Ask them what they would like."/>
      <OwnPhoto photo={photo}/>
      <Card flat><Text style={type.eyebrow}>Special instructions</Text><Text style={[type.small, { color: palette.text, marginTop: 4 }]}>{e.notes || 'None provided.'}</Text></Card>
    </Card>
    <PriceCard key={`${e.id}:${e.price.status}:${e.price.proposed}`} e={e}/>
    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
      <Btn size="lg" glyph="check" label="COMPLETE SERVICE" disabled={e.price.status !== 'agreed'} onPress={() => q.complete(e)} style={{ flex: 1, minWidth: 180 }}/>
      <Btn size="lg" variant="danger" label="CANCEL SERVICE" onPress={() => q.cancelService(e)}/>
    </View>
    {e.price.status !== 'agreed' && <Text style={type.caption}>Complete service unlocks once the customer has agreed to the final price.</Text>}
    {q.sheets}
  </View>;
}

function useEntryPhoto(entry: Entry) {
  const [photo, setPhoto] = useState<{ id: string; photo: Photo } | null>(null);
  useEffect(() => {
    if (!entry.hasPhoto) return;
    let live = true;
    void staffApi.photo(entry.id).then(p => { if (live && p) setPhoto({ id: entry.id, photo: p }); }, () => {});
    return () => { live = false; };
  }, [entry.id, entry.hasPhoto]);
  return photo?.id === entry.id && entry.hasPhoto ? photo.photo : null;
}
function CustomerFace({ photo, entry }: { photo: Photo | null; entry: Entry }) {
  if (photo) return <Image source={{ uri: `data:${photo.mime};base64,${photo.data}` }} accessibilityLabel="Customer photo" style={{ width: 72, height: 72, borderRadius: 18 }}/>;
  return <View style={{ width: 72, height: 72, borderRadius: 18, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ flexShrink: 1, fontFamily: fonts.headBold, fontSize: 26, color: '#fff' }}>{entry.name[0]?.toUpperCase()}</Text></View>;
}
function OwnPhoto({ photo }: { photo: Photo | null }) {
  if (!photo) return null;
  return <View style={{ gap: 6 }}><Text style={type.eyebrow}>Customer&apos;s own photo</Text>
    <Image source={{ uri: `data:${photo.mime};base64,${photo.data}` }} accessibilityLabel="Customer photo" style={{ width: '100%', height: 260, borderRadius: 14 }} resizeMode="cover"/></View>;
}

function PriceCard({ e }: { e: Entry }) {
  const { run } = useBusiness();
  const [repricing, setRepricing] = useState<string | null>(null);
  const [amount, setAmount] = useState(e.price.status === 'proposed' ? String(Math.round(e.price.proposed ?? 0)) : '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rp = repricing === e.id;
  const ps = e.price.status;
  const agreed = e.price.agreed != null;
  const submit = async (inPerson: boolean) => {
    const n = Number(amount);
    if (amount.trim() === '' || !(n > 0)) { setError(inPerson ? 'Enter the agreed price first.' : 'Enter the price you agreed with the customer first.'); return; }
    if (rp && !note.trim()) { setError('Please add a reason for the price change.'); return; }
    const r = await run(() => staffApi.propose(e.id, Math.round(n), note.trim(), inPerson),
      x => inPerson ? `Agreed price recorded: ${LKR(x.price.agreed)}.` : 'Price sent to the customer for confirmation.');
    if (r) { setRepricing(null); setAmount(''); setNote(''); }
  };
  const col = (l: string, v: string, tone: 'ok' | 'dim' | null) => <View style={{ gap: 2, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}><Text style={b.prL}>{l}</Text><Text style={[b.prV, tone === 'ok' && { color: palette.okInk }, tone === 'dim' && b.prDim]}>{v}</Text></View>;
  return <Card style={{ gap: 12 }}>
    <Text style={type.eyebrow}>Price</Text>
    <View style={{ gap: 8 }}>
      {col('Branch starting price (minimum)', `From ${LKR(e.price.start)}`, 'dim')}
      {col('Agreed final price', agreed ? LKR(e.price.agreed) : ps === 'proposed' ? `${LKR(e.price.proposed)} proposed` : 'Not agreed yet', agreed ? 'ok' : 'dim')}
      {col('Amount collected', e.price.collected != null ? LKR(e.price.collected) : 'Not recorded yet', e.price.collected != null ? 'ok' : 'dim')}
    </View>
    {ps === 'agreed' && !rp ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <Pill tone="ok" label="✓ Agreed with customer"/>
      <Btn size="sm" variant="soft" label="Change price (needs customer agreement)" onPress={() => { setRepricing(e.id); setAmount(String(Math.round(e.price.agreed ?? 0))); setError(null); }}/>
    </View> : <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 12.5, color: palette.text }}>{rp ? 'Update the price' : 'Confirm the final price with the customer before continuing.'}</Text>
        {ps === 'proposed' && <Pill tone="warn" label="Waiting for customer"/>}
        {ps === 'discuss' && <Pill tone="warn" label="Customer wants to discuss"/>}
      </View>
      <Field label="Final price (LKR)" value={amount} onChangeText={t => { setAmount(t.replace(/[^\d]/g, '')); setError(null); }}
        keyboardType="number-pad" inputMode="numeric" placeholder={`e.g. ${Math.round(e.price.start + 400)}`} error={error}
        hint={`Branch starting price is ${LKR(e.price.start)} (minimum). Enter the price for this service and style.`}/>
      {rp && <Field label="Reason for change" value={note} onChangeText={t => { setNote(t); setError(null); }} maxLength={80} placeholder="e.g. added beard design"/>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn glyph="send" label="Send to customer to confirm" onPress={() => void submit(false)}/>
        <Btn variant="ghost" glyph="check" label="Customer agreed in person" onPress={() => void submit(true)}/>
        {rp && <Btn variant="soft" label="Keep current price" onPress={() => { setRepricing(null); setError(null); }}/>}
      </View>
    </View>}
    {e.priceLog.length > 0 && <View style={{ borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 8, gap: 2 }}>
      {e.priceLog.map((l, i) => <Text key={i} style={type.caption}>{fmtT(l.at)} · {l.by}{l.amount ? ` · ${LKR(l.amount)}` : ''} · {l.note}</Text>)}
    </View>}
  </Card>;
}

