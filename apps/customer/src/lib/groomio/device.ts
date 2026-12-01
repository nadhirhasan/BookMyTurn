import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TicketRef } from './types';

// What this device remembers: guest mode, the private keys of tickets it joined (so a guest can
// reopen them), and which ticket My queue shows. Keys never leave the device except to the API.
export type DeviceState = { guest: boolean; tickets: TicketRef[]; current: TicketRef | null };
const KEY = 'groomio.customer.device.v2';
const empty: DeviceState = { guest: false, tickets: [], current: null };

const isRef = (v: unknown): v is TicketRef => !!v && typeof v === 'object'
  && typeof (v as TicketRef).id === 'string' && typeof (v as TicketRef).key === 'string' && typeof (v as TicketRef).token === 'string';

export async function loadDevice(): Promise<DeviceState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return empty;
    const v = JSON.parse(raw) as Partial<DeviceState>;
    return { guest: v.guest === true, tickets: Array.isArray(v.tickets) ? v.tickets.filter(isRef).slice(0, 20) : [], current: isRef(v.current) ? v.current : null };
  } catch { return empty; }
}
export async function saveDevice(state: DeviceState) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify({ ...state, tickets: state.tickets.slice(0, 20) })); } catch { /* storage full or unavailable: keep working in memory */ }
}
export const rememberTicket = (state: DeviceState, ref: TicketRef): DeviceState =>
  ({ ...state, current: ref, tickets: [ref, ...state.tickets.filter(t => t.id !== ref.id)].slice(0, 20) });
