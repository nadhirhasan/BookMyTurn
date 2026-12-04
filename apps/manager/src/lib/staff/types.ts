// Shapes returned by the groomio_staff API (supabase/migrations/20261202090000_groomio_staff_api.sql).
import type { StyleRef } from '@customer/lib/groomio/types';

export type Role = 'owner' | 'manager' | 'receptionist' | 'barber';
export type Availability = 'available' | 'break' | 'off';
export type EntryStatus = 'not_arrived' | 'arrived' | 'waiting' | 'in_service' | 'completed' | 'cancelled' | 'absent' | 'expired';

export type Me = {
  staff: true; staffId: string; role: Role; name: string; status: Availability; specialty: string;
  business: { id: string; name: string; status: 'active' | 'pending' | 'suspended' | 'rejected'; demo: boolean; commission: number };
  branch: { id: string; name: string; short: string } | null;
  memberships: { staffId: string; role: Role; business: string; branch: string | null }[];
};

export type Branch = {
  id: string; slug: string; name: string; short: string; salon: string; area: string; address: string; phone: string;
  status: 'active' | 'pending' | 'suspended'; accepting: boolean; open: boolean; opensAt: string; closesAt: string;
  window: number; latePolicy: 'expire' | 'moveback'; verifyLockedMinutes: number;
  latitude: number | null; longitude: number | null;
  services: { id: string; name: string; price: number }[];
};

export type Barber = { id: string; name: string; role: Role; specialty: string; status: Availability; branchId: string; current: { id: string; token: string; name: string } | null };

export type PriceLog = { at: string; by: string; amount: number | null; note: string };
export type Entry = {
  id: string; token: string; name: string; type: 'remote' | 'walkin' | 'appointment'; status: EntryStatus; branchId: string; arrived: boolean;
  deadline: string | null; joinedAt: string; positionAt: string; arrivedAt: string | null; startedAt: string | null; endedAt: string | null; lateMoves: number;
  service: { id: string; name: string; minutes: number };
  barber: { id: string; name: string } | null;
  hairstyle: StyleRef | null; styleAlert: boolean; styleChange: { at: string; from: string | null; to: string | null } | null;
  hasPhoto: boolean; notes: string; account: boolean;
  price: { start: number; proposed: number | null; agreed: number | null; status: 'proposed' | 'agreed' | 'discuss' | null; collected: number | null; outstanding: number | null; payment: 'paid' | 'partial' | 'unpaid' | null; method: string | null };
  priceLog: PriceLog[];
};

export type Board = { branches: Branch[]; barbers: Barber[]; entries: Entry[]; serverNow: string };

export type BranchStats = { id: string; name: string; short: string; customers: number; remote: number; walkin: number; waiting: number; completed: number; salesToday: number; salesMonth: number; activeBarbers: number };
export type Dashboard = { branches: BranchStats[]; week: { day: string; sales: number }[]; live: { id: string; token: string; name: string; service: string; status: EntryStatus }[] };

export type StaffMember = { id: string; name: string; role: Exclude<Role, 'owner'>; specialty: string; status: Availability; branchId: string; email: string | null; linked: boolean; self: boolean };
export type ServiceRow = { id: string; name: string; minutes: number; branches: Record<string, { price: number; enabled: boolean }> };

export type VerifyResult = { ok: true; entry: string; token: string; name: string } | { ok: false; reason: 'format' | 'mismatch' | 'locked' | 'locked_now'; left?: number; minutes?: number };

export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', manager: 'Manager', receptionist: 'Receptionist', barber: 'Barber' };
export const STATUS_LABEL: Record<Availability, string> = { available: 'Available', break: 'On break', off: 'Off today' };
export const isLive = (s: EntryStatus) => s === 'not_arrived' || s === 'arrived' || s === 'waiting' || s === 'in_service';
export const isWaiting = (s: EntryStatus) => s === 'not_arrived' || s === 'arrived' || s === 'waiting';

// Matches groomio_private.staff_can on the server; the server still checks every action.
const PERMS: Record<Role, string[]> = {
  owner: ['all'],
  manager: ['queue', 'arrive', 'walkin', 'assign', 'cancel', 'absent', 'team', 'overview'],
  receptionist: ['queue', 'arrive', 'walkin', 'assign', 'cancel', 'absent'],
  barber: ['serve', 'walkin', 'arrive', 'absent'],
};
export type Perm = 'queue' | 'arrive' | 'walkin' | 'assign' | 'cancel' | 'absent' | 'team' | 'overview' | 'serve';
export const can = (role: Role | undefined, p: Perm) => !!role && (PERMS[role].includes('all') || PERMS[role].includes(p));
