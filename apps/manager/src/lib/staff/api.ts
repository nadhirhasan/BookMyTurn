import { createAuth } from '@customer/lib/groomio/auth';
import type { Catalogue, Photo } from '@customer/lib/groomio/types';
import { getSupabaseClient } from '../client';
import type { Availability, Barber, Board, Branch, Dashboard, Entry, Me, ServiceRow, StaffMember, VerifyResult } from './types';

// Server error codes from groomio_staff and the queue engine, in the prototype's wording.
const MESSAGES: Record<string, string> = {
  sign_in_required: 'Please sign in again.',
  not_staff: 'This account is not linked to a salon.',
  not_allowed: 'Your role does not allow this action.',
  not_found: 'That record could not be found. Refresh and try again.',
  not_your_customer: 'This customer is assigned to another barber.',
  not_arrived: "Verify the customer's arrival code first.",
  barber_unavailable: 'That barber is not available right now.',
  barber_busy: 'Complete the current service first.',
  has_customers: 'This barber still has customers waiting. Reassign them first.',
  branch_unavailable: 'This branch is not taking customers right now.',
  branch_closed: 'This branch is closed right now.',
  service_unavailable: 'That service is not offered at this branch.',
  style_unavailable: 'That hairstyle is no longer in the catalogue.',
  queue_full: 'This branch queue is full right now.',
  service_started: 'The service has already started.',
  invalid_transition: 'This queue entry can no longer be changed.',
  price_not_agreed: 'Complete service unlocks once the customer has agreed to the final price.',
  no_price_proposed: 'Propose a price first.',
  reason_required: 'Please add a reason for the price change.',
  invalid_amount: 'Enter a valid amount in LKR.',
  no_account: 'This customer joined without an account, so alerts cannot be sent.',
  invalid_name: 'Enter a name of 2 to 40 characters.',
  invalid_email: 'Enter a valid email address.',
  invalid_phone: 'Enter a valid contact number.',
  invalid_address: 'Enter the branch address.',
  invalid_hours: 'Check the opening hours and arrival deadline. Closing must be after opening.',
  invalid_minutes: 'Enter the service time in minutes (5 to 240).',
  service_exists: 'A service with that name already exists.',
  invalid_owner_name: 'Enter your name.',
  invalid_salon_name: 'Enter the salon name.',
  invalid_branch_name: 'Enter a name for each branch.',
  invalid_service_name: 'Give each service a name.',
  invalid_services: 'Add your services and starting prices.',
  invalid_map: 'Enter a Google Maps link starting with https://, or leave it empty.',
  no_service: 'Turn on at least one service and set its starting price.',
  no_barber: 'Add at least one barber so customers can join your queue.',
  duplicate_email: 'Each staff member needs a different email address.',
  invalid_request: 'Something was not right with that request. Please try again.',
};

export class ApiError extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { client } = getSupabaseClient();
  if (!client) throw new ApiError('Groomio Business is not connected to its database on this build.', 'unconfigured');
  let result;
  try {
    result = await (client.rpc as (f: string, a?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>)(fn, args);
  } catch {
    throw new ApiError('Could not connect. Check your connection and try again.', 'network');
  }
  if (result.error) {
    const code = result.error.message ?? '';
    const dup = result.error.code === '23505' || code.includes('duplicate key');
    throw new ApiError(dup ? 'Another staff member already uses that email address.' : MESSAGES[code] ?? 'Something went wrong. Please try again.', dup ? 'duplicate' : code || 'unknown');
  }
  return result.data as T;
}

let acting: string | null = null;
/** The staff record every call acts as (people can belong to more than one business). */
export const setActingStaff = (id: string | null) => { acting = id; };
const call = <T>(action: string, data: Record<string, unknown> = {}) => rpc<T>('groomio_staff', { p_action: action, p_data: acting ? { staff: acting, ...data } : data });
const scope = (branch: string) => branch === 'all' ? {} : { branch };

export const staffApi = {
  me: () => call<Me | { staff: false }>('me'),
  board: (branch: string) => call<Board>('board', scope(branch)),
  dashboard: (branch: string) => call<Dashboard>('dashboard', scope(branch)),
  hairstyles: () => rpc<Catalogue>('groomio_hairstyles'),
  verify: (branch: string, code: string, entry?: string) => call<VerifyResult>('verify', { branch, code, ...(entry ? { entry } : {}) }),
  walkin: (input: { branch: string; name: string; service: string; barber: string }) => call<Entry>('walkin', input),
  assign: (entry: string, barber: string) => call<Entry>('assign', { entry, barber }),
  absent: (entry: string) => call<Entry>('absent', { entry }),
  cancel: (entry: string) => call<Entry>('cancel', { entry }),
  reinstate: (entry: string) => call<Entry>('reinstate', { entry }),
  resend: (entry: string) => call<{ ok: true }>('resend', { entry }),
  photo: (entry: string) => call<Photo | null>('photo', { entry }),
  seen: (entry: string) => call<{ ok: true }>('seen', { entry }),
  start: (entry: string) => call<Entry>('start', { entry }),
  propose: (entry: string, amount: number, note: string, inPerson: boolean) => call<Entry>('propose', { entry, amount, note, inPerson }),
  complete: (entry: string, collected: number, method: string, notes: string) => call<Entry>('complete', { entry, collected, method, notes }),
  cancelService: (entry: string, requeue: boolean) => call<Entry>('cancel_service', { entry, requeue }),
  setStatus: (status: Availability, barber?: string) => call<Barber>('set_status', { status, ...(barber ? { barber } : {}) }),
  staffList: () => call<StaffMember[]>('staff_list'),
  saveStaff: (input: { id?: string; name: string; role: string; status: Availability; specialty: string; branch?: string; email: string }) => call<StaffMember[]>('save_staff', input),
  removeStaff: (id: string) => call<StaffMember[]>('remove_staff', { id }),
  transfer: (id: string, branch: string) => call<StaffMember[]>('transfer', { id, branch }),
  updateBranch: (input: { branch: string; address: string; phone: string; opensAt: string; closesAt: string; window: number; accepting: boolean; latePolicy: string }) => call<Branch>('update_branch', input),
  addBranch: (input: { name: string; address: string; phone: string; opensAt: string; closesAt: string }) => call<Branch>('add_branch', input),
  services: () => call<ServiceRow[]>('services'),
  saveService: (input: { id?: string; name: string; minutes: number; price?: number }) => call<ServiceRow[]>('save_service', input),
  setPrice: (branch: string, service: string, price: number) => call<ServiceRow[]>('set_price', { branch, service, price }),
  toggleService: (branch: string, service: string) => call<ServiceRow[]>('toggle_service', { branch, service }),
  addServiceToBranch: (branch: string, service: string) => call<ServiceRow[]>('add_service_to_branch', { branch, service }),
};

export type Registration = {
  owner: { name: string; phone: string };
  salon: { name: string; branch: string; phone: string; address: string; mapUrl: string; opensAt: string; closesAt: string; description: string };
  services: { code?: string; name: string; icon: string; minutes: number; price: number; enabled: boolean; hair?: boolean }[];
  staff: { name: string; role: 'manager' | 'receptionist' | 'barber'; email: string; specialty?: string }[];
  branches: { name: string; address: string; phone: string; opensAt: string; closesAt: string }[];
};
/** Creates the owner's business, salons, services and staff invitations; live at once. */
export const registerSalon = (data: Registration) => rpc<Me>('groomio_register', { p_data: data });

export const staffAuth = createAuth(getSupabaseClient, 'Sign-in is unavailable on this build.');
