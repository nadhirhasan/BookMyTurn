// Queue management, Barbers and Customer assistance (prototype bQueue, bTeam, bAssist).
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Icon } from '@customer/components/Icon';
import { Avatar, Btn, Card, Chip, ChipRow, Pill } from '@customer/components/kit';
import { staffApi } from '@/lib/staff/api';
import { can, isLive, STATUS_LABEL, type Availability, type Entry } from '@/lib/staff/types';
import { useBusiness } from '@/providers/BusinessProvider';
import { fonts, palette, type } from '@/theme';
import { EntryCard, Muted, SecHead, shortBranch, statusTone, useNow } from '../biz';
import { useQueueActions } from '../queue-actions';
import { NoSalonYet } from './owner';

const FILTERS = [['active', 'Active'], ['waiting', 'Waiting'], ['in_service', 'In service'], ['completed', 'Completed'], ['absent', 'Absent'], ['cancelled', 'Cancelled']] as const;
type Filter = typeof FILTERS[number][0];
const match = (e: Entry, f: Filter) => f === 'active' ? isLive(e.status)
  : f === 'waiting' ? e.status === 'not_arrived' || e.status === 'arrived' || e.status === 'waiting'
    : f === 'absent' ? e.status === 'absent' || e.status === 'expired' : e.status === f;

export function QueueTab() {
  const { me, board, boardError, skew } = useBusiness();
  const q = useQueueActions();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>('active');
  const [only, setOnly] = useState('all');
  if (!board) return <Muted center>{boardError ?? 'Loading the queue…'}</Muted>;
  if (!board.branches.length) return <NoSalonYet what="Customers join your queue from the Groomio app once your salon is listed. Add it and pin it on the map to go live."/>;
  const multi = board.branches.length > 1;
  const list = board.entries.filter(e => match(e, filter) && (!multi || only === 'all' || e.branchId === only))
    .sort((a, b) => filter === 'completed' ? (b.endedAt ?? '').localeCompare(a.endedAt ?? '') : a.positionAt.localeCompare(b.positionAt));
  return <>
    <SecHead title="Queue management" sub={multi ? 'All branches. Each branch queue is independent.' : board.branches[0]?.name}
      right={<View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {can(me?.role, 'arrive') && <Btn variant="ghost" glyph="shield" label="Verify arrival" onPress={q.verify}/>}
        {can(me?.role, 'walkin') && <Btn glyph="plus" label="Add walk-in" onPress={q.walkin}/>}
      </View>}/>
    <ChipRow>{FILTERS.map(([k, l]) => <Chip key={k} label={l} on={filter === k} onPress={() => setFilter(k)}/>)}</ChipRow>
    {multi && <ChipRow>
      <Chip label="All branches" on={only === 'all'} onPress={() => setOnly('all')}/>
      {board.branches.map(br => <Chip key={br.id} label={`${shortBranch(br.name)} (${board.entries.filter(e => e.branchId === br.id && isLive(e.status)).length})`} on={only === br.id} onPress={() => setOnly(br.id)}/>)}
    </ChipRow>}
    <View style={{ gap: 8 }}>
      {list.map(e => <EntryCard key={e.id} e={e} now={now} skew={skew} showBranch={multi} branchName={q.branchName(e.branchId)} actions={q.actionsFor(e)}/>)}
      {!list.length && <Muted center>Nothing here.</Muted>}
    </View>
    {q.sheets}
  </>;
}

export function TeamTab() {
  const { me, board, run } = useBusiness();
  if (!board || !me) return <Muted center>Loading the team…</Muted>;
  const br = board.branches[0];
  const set = (id: string, name: string, v: Availability) => run(() => staffApi.setStatus(v, id), `${name} is now ${STATUS_LABEL[v].toLowerCase()}.`);
  return <>
    <Text accessibilityRole="header" style={type.section}>Barbers · {br?.name}</Text>
    <View style={{ gap: 14 }}>
      {board.barbers.map(s => <Card key={s.id} style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={s.name} color={palette.teal}/>
          <View style={{ flex: 1 }}><Text style={type.h3}>{s.name}</Text><Text style={type.caption}>{s.specialty}</Text></View>
          <Pill tone={statusTone(s.status)} label={STATUS_LABEL[s.status]}/>
        </View>
        <Text style={type.small}>{s.current ? <>Serving <Text style={{ flexShrink: 1, fontFamily: fonts.bold, color: palette.text }}>{s.current.name}</Text> ({s.current.token})</> : 'Chair free'}</Text>
        {me.role === 'manager' && <ChipRow wrap>{(['available', 'break', 'off'] as const).map(v => <Chip key={v} label={STATUS_LABEL[v]} accessibilityLabel={`${s.name}: ${STATUS_LABEL[v]}`} on={s.status === v}
          onPress={() => { if (s.status !== v) void set(s.id, s.name, v); }}/>)}</ChipRow>}
      </Card>)}
      {!board.barbers.length && <Muted center>No barbers at this branch yet.</Muted>}
    </View>
  </>;
}

export function AssistTab() {
  const { board, skew } = useBusiness();
  const q = useQueueActions();
  const now = useNow();
  const [search, setSearch] = useState('');
  if (!board) return <Muted center>Loading…</Muted>;
  const t = search.trim().toLowerCase();
  const list = board.entries.filter(e => !t || `${e.name} ${e.token}`.toLowerCase().includes(t))
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)).slice(0, 12);
  return <>
    <View><Text accessibilityRole="header" style={type.section}>Customer assistance</Text>
      <Text style={type.caption}>Find a customer by name or queue code in {shortBranch(board.branches[0]?.name ?? '')}.</Text></View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.white, borderWidth: 1.5, borderColor: palette.line, borderRadius: 14, paddingHorizontal: 12 }}>
      <Icon name="search" color={palette.steel}/>
      <TextInput accessibilityLabel="Name or code" value={search} onChangeText={setSearch} placeholder="Name or code, for example UN023" placeholderTextColor={palette.text2} autoComplete="off" autoCapitalize="none"
        style={{ flex: 1, paddingVertical: 12, fontFamily: fonts.medium, fontSize: 14, color: palette.text, outlineStyle: 'none' } as object}/>
    </View>
    <View style={{ gap: 8 }}>
      {list.map(e => <EntryCard key={e.id} e={e} now={now} skew={skew} actions={q.actionsFor(e, { assist: true })}/>)}
      {!list.length && <Muted center>No customers found.</Muted>}
    </View>
    {q.sheets}
  </>;
}
