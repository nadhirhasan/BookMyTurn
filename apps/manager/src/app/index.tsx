// The Business app: business header, role tabs and the active tab (prototype businessApp).
import { Text } from 'react-native';
import { Note } from '@customer/components/kit';
import { Page } from '@/components/biz';
import { MyQueueTab, ServeTab } from '@/components/tabs/barber';
import { AssistTab, QueueTab, TeamTab } from '@/components/tabs/front-desk';
import { BranchesTab, DashboardTab, ServicesTab, StaffTab } from '@/components/tabs/owner';
import { useBusiness } from '@/providers/BusinessProvider';
import { type } from '@/theme';

export default function BusinessHome() {
  const { me, tab, board } = useBusiness();
  if (!me) return null;
  const pending = me.role === 'owner' ? (board?.branches ?? []).filter(b => b.status !== 'active') : [];
  const Body = { dash: DashboardTab, queue: QueueTab, team: TeamTab, assist: AssistTab, my: MyQueueTab, serve: ServeTab, branches: BranchesTab, staff: StaffTab, services: ServicesTab }[tab];
  return <Page>
    {pending.length > 0 && <Note glyph="alert"><Text style={[type.small, { fontWeight: '700' }]}>Not shown to customers:</Text> {pending.map(b => b.salon).join(', ')} {pending.length > 1 ? 'are' : 'is'} suspended.</Note>}
    <Body/>
  </Page>;
}
