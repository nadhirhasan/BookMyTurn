import { getSupabaseClient } from '../supabase/client';
import type { Appointment, AppNotification, Catalogue, CustomerState, Photo, ProfileSummary, Salon, SalonDetail, Ticket, TicketRef, Visit } from './types';

// Server error codes raised by the Groomio API, shown with the prototype's wording.
const MESSAGES: Record<string, string> = {
  not_found: 'That queue could not be found. Check your token and key.',
  branch_unavailable: 'This salon is not taking customers right now.',
  branch_closed: 'This salon is closed right now. Try again during opening hours.',
  service_unavailable: 'That service is not available at this salon.',
  barber_unavailable: 'That barber is not available right now. Choose another or any available barber.',
  style_unavailable: 'That hairstyle is no longer in the catalogue.',
  already_in_queue: 'You are already in a queue. Open My queue to see it.',
  queue_full: 'This salon queue is full right now. Please try again later.',
  service_started: 'The service has already started. Talk to your barber.',
  invalid_transition: 'This queue entry can no longer be changed.',
  no_price_proposed: 'Your barber has not proposed a price yet.',
  not_completed: 'You can rate your visit once it is complete.',
  already_reviewed: 'You have already reviewed this visit.',
  sign_in_required: 'Create an account or log in to do this.',
  invalid_name: 'Enter a name of up to 40 characters.',
  invalid_phone: 'Enter a valid mobile number.',
  photo_too_large: 'That photo is too large. Choose a smaller photo.',
  photo_invalid: 'That photo could not be used. Choose another photo.',
  slot_unavailable: 'That time is no longer available. Choose another time.',
  too_many_appointments: 'You already have three upcoming appointment requests.',
  invalid_request: 'Something was not right with that request. Please try again.',
};

export class ApiError extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

function client() {
  const { client } = getSupabaseClient();
  if (!client) throw new ApiError('The salon service is not configured on this device.', 'unconfigured');
  return client;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  let result;
  try {
    result = await (client().rpc as (f: string, a?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>)(fn, args);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Could not connect. Check your connection and try again.', 'network');
  }
  if (result.error) {
    const code = result.error.message ?? '';
    throw new ApiError(MESSAGES[code] ?? 'Something went wrong. Please try again.', code || 'unknown');
  }
  return result.data as T;
}

const customer = <T>(action: string, data: Record<string, unknown> = {}) => rpc<T>('groomio_customer', { p_action: action, p_data: data });
const ref = (t: Pick<TicketRef, 'id' | 'key'>) => ({ id: t.id, key: t.key });
const refs = (tickets: TicketRef[]) => ({ tickets: tickets.map(ref) });

export const api = {
  salons: () => rpc<Salon[]>('groomio_salons'),
  salon: (slug: string) => rpc<SalonDetail>('groomio_salon', { p_slug: slug }),
  hairstyles: () => rpc<Catalogue>('groomio_hairstyles'),
  state: (tickets: TicketRef[], current: TicketRef | null) => customer<CustomerState>('state', { ...refs(tickets), ...(current ? { current: ref(current) } : {}) }),
  join: (input: { branch: string; service: string; barber: string; style: string | null; notes: string; name: string; photo: Photo | null }) =>
    customer<{ key: string; ticket: Ticket }>('join', input),
  ticket: (t: TicketRef) => customer<Ticket>('ticket', ref(t)),
  reopen: (token: string, key: string) => customer<{ ok: true; ticket: Ticket } | { ok: false; reason: 'format' | 'mismatch' | 'locked'; minutes?: number }>('reopen', { token, key }),
  leave: (t: TicketRef) => customer<Ticket>('leave', ref(t)),
  rejoin: (t: TicketRef) => customer<{ key: string; ticket: Ticket }>('rejoin', ref(t)),
  setStyle: (t: TicketRef, style: string | null) => customer<Ticket>('style', { ...ref(t), style }),
  agree: (t: TicketRef) => customer<Ticket>('agree', ref(t)),
  discuss: (t: TicketRef) => customer<Ticket>('discuss', ref(t)),
  review: (t: TicketRef, rating: number, comment: string) => customer<Ticket>('review', { ...ref(t), rating: String(rating), comment }),
  favourite: (style: string, on: boolean) => customer<string[]>('favourite', { style, on }),
  notifications: (tickets: TicketRef[]) => customer<AppNotification[]>('notifications', refs(tickets)),
  visits: (tickets: TicketRef[]) => customer<Visit[]>('visits', refs(tickets)),
  profile: (tickets: TicketRef[]) => customer<ProfileSummary>('profile', refs(tickets)),
  updateProfile: (name: string, phone: string) => customer<{ name: string }>('update_profile', { name, phone }),
  slots: (branch: string, service: string, barber: string | null, date: string) => customer<string[]>('slots', { branch, service, barber, date }),
  book: (input: { branch: string; service: string; barber: string | null; date: string; time: string; notes: string }) => customer<Appointment[]>('book', input),
  appointments: () => customer<Appointment[]>('appointments'),
  cancelAppointment: (id: string) => customer<Appointment[]>('cancel_appointment', { id }),
};

/** Public URL of a file in a public Storage bucket (hairstyle photos, salon media). */
export function mediaUrl(bucket: 'hairstyles' | 'branch-media', path: string | null | undefined) {
  if (!path) return null;
  if (/^(https?:|data:)/.test(path)) return path;
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
  return base ? `${base}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}` : null;
}
